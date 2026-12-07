/** Reads a picked file as a data URL for the JSON RPC upload path. */
export function readDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Không đọc được tệp. Bạn chọn lại.'))
    reader.onerror = reader.onabort = () => reject(new Error('Không đọc được tệp. Bạn chọn lại.'))
    reader.readAsDataURL(file)
  })
}
