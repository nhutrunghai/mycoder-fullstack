import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { loadHomeMeta } from '../data/apiClient.js'

export function useJobSearchCategories() {
  const { data } = useQuery({
    queryKey: ['home', 'meta'],
    queryFn: loadHomeMeta,
    staleTime: 5 * 60 * 1000,
  })
  return useMemo(() => [
    { label: 'Tất cả lĩnh vực', value: '' },
    ...(data?.categories || []).map(({ name, id }) => ({ label: name, value: String(id) })),
  ], [data])
}

export const jobSearchLocations = [
  { label: 'Tất cả địa điểm', value: '' },
  { label: 'Hồ Chí Minh', value: 'Ho Chi Minh' },
  { label: 'Hà Nội', value: 'Ha Noi' },
  { label: 'Đà Nẵng', value: 'Da Nang' },
  { label: 'Hải Phòng', value: 'Hai Phong' },
  { label: 'Cần Thơ', value: 'Can Tho' },
  { label: 'Remote', value: 'Remote' },
]

export const jobSearchTypes = [
  { label: 'Tất cả hình thức', value: '' },
  { label: 'Toàn thời gian', value: 'full-time' },
  { label: 'Bán thời gian', value: 'part-time' },
  { label: 'Thực tập', value: 'internship' },
  { label: 'Hợp đồng', value: 'contract' },
  { label: 'Từ xa', value: 'remote' },
]
