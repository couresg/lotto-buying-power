import { inflateRawSync } from 'node:zlib'

/** 압축 파일의 목록을 읽어, 이름으로 내용을 꺼내는 함수를 돌려준다. */
export function readZip(zip: Buffer): (name: string) => Buffer {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
  if (end < 0) throw new Error('압축 파일이 아닙니다')
  const entries = new Map<string, { method: number; size: number; offset: number }>()
  let at = zip.readUInt32LE(end + 16)
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const nameLength = zip.readUInt16LE(at + 28)
    entries.set(zip.toString('utf8', at + 46, at + 46 + nameLength), {
      method: zip.readUInt16LE(at + 10), size: zip.readUInt32LE(at + 20), offset: zip.readUInt32LE(at + 42),
    })
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32)
  }
  return (name) => {
    const entry = entries.get(name)
    if (!entry) throw new Error(`압축 파일 안에 ${name}이 없습니다`)
    const start = entry.offset + 30 + zip.readUInt16LE(entry.offset + 26) + zip.readUInt16LE(entry.offset + 28)
    const data = zip.subarray(start, start + entry.size)
    return entry.method === 0 ? data : inflateRawSync(data)
  }
}
