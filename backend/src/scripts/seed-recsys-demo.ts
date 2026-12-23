import 'dotenv/config'
import { MongoClient, ObjectId } from 'mongodb'
import databaseService from '~/configs/database.config.js'
import env from '~/configs/env.config.js'
import { JobApplicationStatus, JobModerationStatus, JobStatus, UserRole, UserStatus } from '~/constants/enums.js'

type UserDoc = {
  _id: ObjectId
  fullName?: string
  email: string
  phone?: string
  skills?: string[]
  role?: number
  status?: number
}

type JobDoc = {
  _id: ObjectId
  company_id: ObjectId
  title: string
  description?: string
  requirements?: string
  location?: string
  job_type?: string
  level?: string
  skills?: string[]
  status?: string
  moderation_status?: string
  published_at?: Date
  created_at?: Date
  updated_at?: Date
  expired_at?: Date
}

type Cluster = {
  name: string
  keywords: string[]
  locations: string[]
  jobTypes: string[]
  levels: string[]
}

type RankedJob = {
  job: JobDoc
  score: number
}

type Feedback = {
  FeedbackType: 'read' | 'save' | 'apply'
  UserId: string
  ItemId: string
  Value: number
  Timestamp: string
}

const DEMO_PROFILES: Record<string, 'backend' | 'frontend'> = {
  'nhuthifc@gmail.com': 'frontend',
  'nhutrunghai@gmail.com': 'backend'
}

const READS_PER_USER = 60
const SAVES_PER_USER = 20
const APPLICATIONS_PER_USER = 6
const GORSE_BATCH_SIZE = 500
const SEED_VERSION = 'recsys-demo-v2'
const RESET_DEMO = process.argv.includes('--reset-demo')

const clusters: Cluster[] = [
  {
    name: 'backend',
    keywords: [
      'backend',
      'node',
      'node.js',
      'typescript',
      'java',
      'spring',
      'golang',
      'python',
      'api',
      'microservices',
      'mongodb',
      'postgresql',
      'redis'
    ],
    locations: ['Ha Noi', 'Hai Phong', 'Da Nang', 'Ho Chi Minh'],
    jobTypes: ['full-time', 'remote', 'contract'],
    levels: ['junior', 'middle', 'senior', 'lead']
  },
  {
    name: 'frontend',
    keywords: [
      'frontend',
      'react',
      'reactjs',
      'javascript',
      'typescript',
      'vue',
      'angular',
      'css',
      'html',
      'next.js',
      'mobile',
      'react native'
    ],
    locations: ['Ha Noi', 'Ho Chi Minh', 'Da Nang'],
    jobTypes: ['full-time', 'remote', 'internship', 'contract'],
    levels: ['intern', 'fresher', 'junior', 'middle', 'senior']
  },
  {
    name: 'data-ai',
    keywords: [
      'data',
      'python',
      'sql',
      'machine learning',
      'deep learning',
      'pytorch',
      'airflow',
      'etl',
      'analytics',
      'data pipeline',
      'model serving',
      'elasticsearch'
    ],
    locations: ['Ha Noi', 'Ho Chi Minh', 'Da Nang', 'Can Tho'],
    jobTypes: ['full-time', 'remote', 'contract'],
    levels: ['fresher', 'junior', 'middle', 'senior', 'lead']
  },
  {
    name: 'devops-cloud',
    keywords: [
      'devops',
      'cloud',
      'aws',
      'docker',
      'kubernetes',
      'terraform',
      'linux',
      'ci/cd',
      'observability',
      'sre',
      'platform'
    ],
    locations: ['Ha Noi', 'Ho Chi Minh', 'Da Nang'],
    jobTypes: ['full-time', 'remote', 'contract'],
    levels: ['junior', 'middle', 'senior', 'lead']
  },
  {
    name: 'qa-product',
    keywords: [
      'qa',
      'quality',
      'testing',
      'playwright',
      'api testing',
      'automation',
      'product',
      'analytics',
      'agile',
      'performance'
    ],
    locations: ['Ha Noi', 'Ho Chi Minh', 'Hai Phong', 'Da Nang'],
    jobTypes: ['full-time', 'remote', 'part-time', 'contract'],
    levels: ['intern', 'fresher', 'junior', 'middle', 'senior']
  },
  {
    name: 'design-business',
    keywords: [
      'design',
      'ui/ux',
      'figma',
      'prototyping',
      'user research',
      'design system',
      'marketing',
      'sales',
      'business',
      'content'
    ],
    locations: ['Ha Noi', 'Ho Chi Minh', 'Da Nang', 'Can Tho'],
    jobTypes: ['full-time', 'remote', 'part-time', 'internship'],
    levels: ['intern', 'fresher', 'junior', 'middle', 'senior']
  }
]

function hash(value: string): number {
  let result = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index)
    result = Math.imul(result, 16777619)
  }
  return result >>> 0
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function textOfJob(job: JobDoc): string {
  return normalize([job.title, job.description, job.requirements, ...(job.skills || [])].filter(Boolean).join(' '))
}

function clusterForUser(user: UserDoc): Cluster {
  const email = user.email.toLowerCase()
  const demoProfile = DEMO_PROFILES[email]
  if (demoProfile) return clusters.find((cluster) => cluster.name === demoProfile) as Cluster

  const source = normalize([user.fullName, user.email, ...(user.skills || [])].filter(Boolean).join(' '))

  const scores = clusters.map((cluster) => ({
    cluster,
    score: cluster.keywords.reduce((total, keyword) => (source.includes(normalize(keyword)) ? total + 1 : total), 0)
  }))
  const best = scores.sort((left, right) => right.score - left.score)[0]
  if (best.score > 0) return best.cluster
  return clusters[hash(user._id.toHexString()) % clusters.length]
}

function scoreJob(job: JobDoc, cluster: Cluster, userId: string): number {
  const text = textOfJob(job)
  const skillScore = cluster.keywords.reduce(
    (total, keyword) => (text.includes(normalize(keyword)) ? total + 5 : total),
    0
  )
  const locationScore = cluster.locations.some((location) =>
    normalize(job.location || '').includes(normalize(location))
  )
    ? 12
    : 0
  const typeScore = cluster.jobTypes.includes(job.job_type || '') ? 8 : 0
  const levelScore = cluster.levels.includes(job.level || '') ? 6 : 0
  const freshness = job.published_at
    ? Math.max(0, 10 - Math.floor((Date.now() - job.published_at.getTime()) / 86400000 / 30))
    : 0
  const stablePreference = (hash(`${SEED_VERSION}:${userId}:${job._id.toHexString()}`) % 100) / 100

  return skillScore + locationScore + typeScore + levelScore + freshness + stablePreference
}

function rankJobs(jobs: JobDoc[], cluster: Cluster, userId: string): RankedJob[] {
  return jobs
    .map((job) => ({ job, score: scoreJob(job, cluster, userId) }))
    .sort((left, right) => right.score - left.score)
}

function eventDate(userId: string, jobId: string, type: string): Date {
  const daysAgo = 1 + (hash(`${SEED_VERSION}:${userId}:${jobId}:${type}`) % 75)
  const minutesAgo = hash(`${jobId}:${type}`) % 1440
  return new Date(Date.now() - daysAgo * 86400000 - minutesAgo * 60000)
}

function buildFeedbackMap(): Map<string, Feedback> {
  return new Map()
}

function addFeedback(map: Map<string, Feedback>, feedback: Feedback) {
  const key = `${feedback.FeedbackType}:${feedback.UserId}:${feedback.ItemId}`
  map.set(key, feedback)
}

async function sendFeedback(feedback: Feedback[]) {
  for (let index = 0; index < feedback.length; index += GORSE_BATCH_SIZE) {
    const batch = feedback.slice(index, index + GORSE_BATCH_SIZE)
    const response = await fetch(`${env.GORSE_API_URL.replace(/\/$/, '')}/api/feedback`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': env.GORSE_API_KEY
      },
      body: JSON.stringify(batch)
    })

    if (!response.ok) {
      const body = await response.text()
      throw new Error(`Gorse feedback batch failed: ${response.status} ${body}`)
    }
  }
}

async function resetDemoData(users: UserDoc[]) {
  const userIds = users.map((user) => user._id)
  if (!userIds.length) return

  await Promise.all([
    databaseService.favoriteJobs.deleteMany({ user_id: { $in: userIds } }),
    databaseService.jobApplications.deleteMany({ candidate_id: { $in: userIds } })
  ])

  const gorseClient = new MongoClient(env.DB_URL)
  await gorseClient.connect()
  try {
    const gorseDb = gorseClient.db('gorse')
    const feedbackRows = await gorseDb
      .collection('gorse_data_feedback')
      .find({ 'feedbackkey.userid': { $in: userIds.map((userId) => userId.toHexString()) } })
      .project({ feedbackkey: 1 })
      .toArray()

    for (const row of feedbackRows) {
      const key = row.feedbackkey as { feedbacktype: string; userid: string; itemid: string }
      const response = await fetch(
        `${env.GORSE_API_URL.replace(/\/$/, '')}/api/feedback/${encodeURIComponent(key.feedbacktype)}/${encodeURIComponent(key.userid)}/${encodeURIComponent(key.itemid)}`,
        {
          method: 'DELETE',
          headers: { 'X-API-Key': env.GORSE_API_KEY }
        }
      )
      if (!response.ok && response.status !== 404) {
        throw new Error(`Gorse feedback reset failed: ${response.status}`)
      }
    }
  } finally {
    await gorseClient.close()
  }

  console.log(
    JSON.stringify({
      resetDemoUsers: users.map((user) => ({ email: user.email, userId: user._id.toHexString() })),
      gorseFeedbackDeleted: true
    })
  )
}

async function main() {
  await databaseService.connect()

  try {
    const now = new Date()
    const [users, jobs, initialFavorites, initialApplications] = await Promise.all([
      databaseService.users
        .find({
          status: UserStatus.ACTIVE
        })
        .toArray() as Promise<UserDoc[]>,
      databaseService.jobs
        .find({
          status: JobStatus.OPEN,
          moderation_status: JobModerationStatus.ACTIVE,
          expired_at: { $gt: now }
        })
        .toArray()
        .then((items) => items.filter((job) => Boolean(job.published_at)) as JobDoc[]),
      databaseService.favoriteJobs.find({}).toArray(),
      databaseService.jobApplications.find({}).toArray()
    ])

    const activeCandidates = users.filter((user) => user.role === UserRole.CANDIDATE)
    const forcedUsers = users.filter((user) => Boolean(DEMO_PROFILES[user.email.toLowerCase()]))
    let existingFavorites = initialFavorites
    let existingApplications = initialApplications

    if (RESET_DEMO) {
      await resetDemoData(forcedUsers)
      ;[existingFavorites, existingApplications] = await Promise.all([
        databaseService.favoriteJobs.find({}).toArray(),
        databaseService.jobApplications.find({}).toArray()
      ])
    }
    const existingInteractionIds = new Set([
      ...existingFavorites.map((favorite) => String(favorite.user_id)),
      ...existingApplications.map((application) => String(application.candidate_id))
    ])
    const existingInteractionUsers = activeCandidates.filter((user) => existingInteractionIds.has(String(user._id)))
    const targetCandidateCount = Math.ceil(activeCandidates.length * 0.9)
    const selectedCandidates = new Map<string, UserDoc>()

    for (const user of [...existingInteractionUsers, ...forcedUsers]) {
      if (user.role === UserRole.CANDIDATE) selectedCandidates.set(user._id.toHexString(), user)
    }

    const remainingCandidates = activeCandidates
      .filter((user) => !selectedCandidates.has(user._id.toHexString()))
      .sort((left, right) => hash(`${SEED_VERSION}:${left._id}`) - hash(`${SEED_VERSION}:${right._id}`))

    for (const user of remainingCandidates) {
      if (selectedCandidates.size >= targetCandidateCount) break
      selectedCandidates.set(user._id.toHexString(), user)
    }

    const selectedUsers = [
      ...selectedCandidates.values(),
      ...forcedUsers.filter((user) => !selectedCandidates.has(user._id.toHexString()))
    ]
    const selectedUserIds = new Set(selectedUsers.map((user) => user._id.toHexString()))
    const feedbackMap = buildFeedbackMap()
    const favoriteOperations = new Map<
      string,
      {
        user_id: ObjectId
        job_id: ObjectId
        created_at: Date
      }
    >()
    const applicationOperations = new Map<
      string,
      {
        job_id: ObjectId
        company_id: ObjectId
        candidate_id: ObjectId
        resume_snapshot: Record<string, unknown>
        cover_letter: string
        status: JobApplicationStatus
        applied_at: Date
        updated_at: Date
      }
    >()
    const viewCounts = new Map<string, number>()
    const clusterCounts = new Map<string, number>()

    const addRawFavorite = (userId: ObjectId, jobId: ObjectId, createdAt: Date) => {
      favoriteOperations.set(`${userId}:${jobId}`, { user_id: userId, job_id: jobId, created_at: createdAt })
    }

    const addRawApplication = (user: UserDoc, job: JobDoc, appliedAt: Date) => {
      const key = `${user._id}:${job._id}`
      const statusOptions = [
        JobApplicationStatus.SUBMITTED,
        JobApplicationStatus.REVIEWING,
        JobApplicationStatus.SHORTLISTED,
        JobApplicationStatus.INTERVIEWING,
        JobApplicationStatus.REJECTED
      ]
      const status = statusOptions[hash(`${SEED_VERSION}:status:${key}`) % statusOptions.length]
      applicationOperations.set(key, {
        job_id: job._id,
        company_id: job.company_id,
        candidate_id: user._id,
        resume_snapshot: {
          full_name: user.fullName,
          email: user.email,
          phone: user.phone,
          skills: user.skills || []
        },
        cover_letter: `Demo application for the ${job.title} position. The candidate profile is aligned with this job family.`,
        status,
        applied_at: appliedAt,
        updated_at: appliedAt
      })
    }

    for (const favorite of existingFavorites) {
      const userId = String(favorite.user_id)
      const jobId = String(favorite.job_id)
      addFeedback(feedbackMap, {
        FeedbackType: 'save',
        UserId: userId,
        ItemId: jobId,
        Value: 1,
        Timestamp: (favorite.created_at || now).toISOString()
      })
    }

    for (const application of existingApplications) {
      const userId = String(application.candidate_id)
      const jobId = String(application.job_id)
      addFeedback(feedbackMap, {
        FeedbackType: 'apply',
        UserId: userId,
        ItemId: jobId,
        Value: 1,
        Timestamp: (application.applied_at || now).toISOString()
      })
    }

    for (const user of selectedUsers) {
      const primaryCluster = clusterForUser(user)
      const secondaryCluster = clusters[(clusters.indexOf(primaryCluster) + 1) % clusters.length]
      clusterCounts.set(primaryCluster.name, (clusterCounts.get(primaryCluster.name) || 0) + 1)
      const primaryRanked = rankJobs(jobs, primaryCluster, user._id.toHexString())
      const secondaryRanked = rankJobs(jobs, secondaryCluster, user._id.toHexString())
      const primaryTop = primaryRanked.slice(0, READS_PER_USER)
      const bridgeJobs = secondaryRanked.slice(0, 12)
      const readJobs = [
        ...new Map([...primaryTop, ...bridgeJobs].map((entry) => [entry.job._id.toHexString(), entry])).values()
      ].slice(0, READS_PER_USER)
      const saveJobs = [
        ...new Map(
          [...primaryRanked.slice(0, SAVES_PER_USER - 5), ...secondaryRanked.slice(0, 5)].map((entry) => [
            entry.job._id.toHexString(),
            entry
          ])
        ).values()
      ].slice(0, SAVES_PER_USER)
      const applyJobs = saveJobs.slice(0, APPLICATIONS_PER_USER)

      for (const { job } of readJobs) {
        const timestamp = eventDate(user._id.toHexString(), job._id.toHexString(), 'read')
        addFeedback(feedbackMap, {
          FeedbackType: 'read',
          UserId: user._id.toHexString(),
          ItemId: job._id.toHexString(),
          Value: 1,
          Timestamp: timestamp.toISOString()
        })
        viewCounts.set(job._id.toHexString(), (viewCounts.get(job._id.toHexString()) || 0) + 1)
      }

      for (const { job } of saveJobs) {
        const timestamp = eventDate(user._id.toHexString(), job._id.toHexString(), 'save')
        addFeedback(feedbackMap, {
          FeedbackType: 'save',
          UserId: user._id.toHexString(),
          ItemId: job._id.toHexString(),
          Value: 1,
          Timestamp: timestamp.toISOString()
        })
        addRawFavorite(user._id, job._id, timestamp)
      }

      for (const { job } of applyJobs) {
        const timestamp = eventDate(user._id.toHexString(), job._id.toHexString(), 'apply')
        addFeedback(feedbackMap, {
          FeedbackType: 'apply',
          UserId: user._id.toHexString(),
          ItemId: job._id.toHexString(),
          Value: 1,
          Timestamp: timestamp.toISOString()
        })
        addRawApplication(user, job, timestamp)
      }
    }

    const favorites = [...favoriteOperations.values()]
    if (favorites.length > 0) {
      await databaseService.favoriteJobs.bulkWrite(
        favorites.map((favorite) => ({
          updateOne: {
            filter: { user_id: favorite.user_id, job_id: favorite.job_id },
            update: { $setOnInsert: favorite },
            upsert: true
          }
        })),
        { ordered: false }
      )
    }

    const applications = [...applicationOperations.values()]
    if (applications.length > 0) {
      await databaseService.jobApplications.bulkWrite(
        applications.map((application) => ({
          updateOne: {
            filter: {
              job_id: application.job_id,
              candidate_id: application.candidate_id
            },
            update: { $setOnInsert: application },
            upsert: true
          }
        })),
        { ordered: false }
      )
    }

    const viewUpdates = [...viewCounts.entries()].map(([jobId, count]) => ({
      updateOne: {
        filter: { _id: new ObjectId(jobId) },
        update: { $max: { view_count: count } }
      }
    }))
    if (viewUpdates.length > 0) {
      await databaseService.jobs.bulkWrite(viewUpdates, { ordered: false })
    }

    const feedback = [...feedbackMap.values()]
    await sendFeedback(feedback)

    console.log(
      JSON.stringify(
        {
          seedVersion: SEED_VERSION,
          eligibleJobs: jobs.length,
          activeCandidates: activeCandidates.length,
          selectedCandidates: selectedCandidates.size,
          selectedUsers: selectedUsers.length,
          demoAccounts: forcedUsers.map((user) => ({
            email: user.email,
            userId: user._id.toHexString(),
            cluster: clusterForUser(user).name
          })),
          clusterCounts: Object.fromEntries(clusterCounts),
          readsPerUser: READS_PER_USER,
          savesPerUser: SAVES_PER_USER,
          applicationsPerUser: APPLICATIONS_PER_USER,
          favoritesUpserted: favorites.length,
          applicationsUpserted: applications.length,
          gorseFeedbackSent: feedback.length
        },
        null,
        2
      )
    )
  } finally {
    await databaseService.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
