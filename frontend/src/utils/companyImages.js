const formats = ['image/png', 'image/jpeg', 'image/webp']
export const imageAccept = formats.join(',')
export function checkCompanyImages(files) {
  if (files.some(file => !formats.includes(file.type) || !file.size || file.size > 4 * 1024 * 1024)) {
    throw new Error('Chọn ảnh PNG, JPEG hoặc WebP, tối đa 4 MB mỗi ảnh.')
  }
}
