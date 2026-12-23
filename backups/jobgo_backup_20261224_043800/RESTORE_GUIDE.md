# JobGo backup restore guide

Backup folder:
`D:\Project-JobGo\backups\jobgo_backup_20261224_043800`

This backup contains:
- `jobgo_mongo.archive.gz`: application database `jobgo`.
- `gorse_mongo.archive.gz`: Gorse data and cache database `gorse`, including users, items and feedback.
- `gorse_data.tar.gz`: the Docker `project-jobgo_gorse_data` volume.
- `gorse.config.toml` and `docker-compose.yml`: the Gorse runtime configuration.
- Elasticsearch create-index payloads and NDJSON data for all current indexes.

## 1. Restore MongoDB

Run from the project root while the `mongo` service is running:

```powershell
docker compose cp "D:\Project-JobGo\backups\jobgo_backup_20261224_043800\jobgo_mongo.archive.gz" mongo:/tmp/jobgo_mongo.archive.gz
docker compose exec -T mongo mongorestore --drop --db jobgo --archive=/tmp/jobgo_mongo.archive.gz --gzip
```

## 2. Restore Gorse Mongo data

Stop Gorse first so it does not write while restoring:

```powershell
docker compose stop gorse
docker compose cp "D:\Project-JobGo\backups\jobgo_backup_20261224_043800\gorse_mongo.archive.gz" mongo:/tmp/gorse_mongo.archive.gz
docker compose exec -T mongo mongorestore --drop --db gorse --archive=/tmp/gorse_mongo.archive.gz --gzip
```

Restore the small Gorse runtime volume if an exact local state is required:

```powershell
docker run --rm `
  --mount "type=volume,src=project-jobgo_gorse_data,dst=/data" `
  --mount "type=bind,src=D:\Project-JobGo\backups\jobgo_backup_20261224_043800,dst=/backup" `
  mongo:8.2 bash -lc "rm -rf /data/* && tar -xzf /backup/gorse_data.tar.gz -C /data"
docker compose start gorse
```

The Mongo `gorse` archive is the important source of truth. The volume archive is optional because Gorse can rebuild cache/model state from Mongo.

## 3. Restore Elasticsearch

The current project exposes Elasticsearch on port `9201`:

```powershell
$backup = "D:\Project-JobGo\backups\jobgo_backup_20261224_043800"
$es = "http://localhost:9201"
$indexes = @("public_jobs_search", "policy_documents_chunks", "candidate_resumes_chunks")

foreach ($index in $indexes) {
  Invoke-RestMethod -Method Delete -Uri "$es/$index" -ErrorAction SilentlyContinue
  Invoke-RestMethod -Method Put -Uri "$es/$index" -ContentType "application/json" -InFile "$backup\elasticsearch_$index.create-index.json"
  curl.exe -X POST "$es/_bulk" -H "Content-Type: application/x-ndjson" --data-binary "@$backup\elasticsearch_$index.data.ndjson"
}
```

## 4. Start and verify

```powershell
docker compose up -d mongo redis elasticsearch kibana embedding-api gorse
Invoke-RestMethod -Uri "http://localhost:8088/api/health/live" -Headers @{ "X-API-Key" = "jobgo-gorse-dev-key" }
Invoke-RestMethod -Uri "http://localhost:9201/_cat/indices?format=json"
```

Do not restore the `.env` file from a backup. It may contain local secrets. Configure environment variables separately.
