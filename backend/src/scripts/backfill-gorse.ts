import 'dotenv/config'
import databaseService from '~/configs/database.config.js'
import recsysSyncService from '~/services/recsys/recsys-sync.service.js'

async function main() {
  await databaseService.connect()

  try {
    const [jobs, favorites, applications] = await Promise.all([
      databaseService.jobs.find({}).toArray(),
      databaseService.favoriteJobs.find({}).toArray(),
      databaseService.jobApplications.find({}).toArray()
    ])

    const syncInBatches = async <T>(items: T[], callback: (item: T) => Promise<void>) => {
      const batchSize = 25
      for (let index = 0; index < items.length; index += batchSize) {
        await Promise.all(items.slice(index, index + batchSize).map(callback))
      }
    }

    await syncInBatches(jobs, (job) => recsysSyncService.syncJob(job))
    await syncInBatches(favorites, (favorite) =>
      recsysSyncService.recordFeedback(favorite.user_id, favorite.job_id, 'save')
    )
    await syncInBatches(applications, (application) =>
      recsysSyncService.recordFeedback(application.candidate_id, application.job_id, 'apply')
    )

    console.log(
      JSON.stringify({
        jobs: jobs.length,
        saves: favorites.length,
        applications: applications.length
      })
    )
  } finally {
    await databaseService.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
