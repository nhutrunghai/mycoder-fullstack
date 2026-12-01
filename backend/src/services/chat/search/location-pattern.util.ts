const vietnameseCharacterClasses: Record<string, string> = {
  a: 'aàáảãạâầấẩẫậăằắẳẵặ',
  d: 'dđ',
  e: 'eèéẻẽẹêềếểễệ',
  i: 'iìíỉĩị',
  o: 'oòóỏõọôồốổỗộơờớởỡợ',
  u: 'uùúủũụưừứửữự',
  y: 'yỳýỷỹỵ'
}

export function buildVietnameseInsensitivePattern(value: string) {
  return [...value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')]
    .map((character) => {
      const normalizedCharacter = character.toLowerCase()
      const characterClass = vietnameseCharacterClasses[normalizedCharacter]

      if (characterClass) return `[${characterClass}]`
      return character.replace(/[.*+?^${}()|[\]\\#@&<>~"]/g, '\\$&')
    })
    .join('')
}
