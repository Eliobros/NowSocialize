// components/school/image.ts - Compressão client-side (economiza dados móveis)

const MAX_WIDTH = 1280
const QUALITY = 0.75

// Reduz a foto para no máx. 1280px de largura e comprime em JPEG/WebP q0.75
export function compressImage(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      URL.revokeObjectURL(url)
      try {
        const scale = Math.min(1, MAX_WIDTH / img.width)
        const width = Math.round(img.width * scale)
        const height = Math.round(img.height * scale)

        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          reject(new Error("Canvas indisponível"))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)

        const outType = file.type === "image/png" ? "image/jpeg" : file.type || "image/jpeg"
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Falha ao comprimir a imagem"))
              return
            }
            resolve(blob)
          },
          outType,
          QUALITY
        )
      } catch (err) {
        reject(err)
      }
    }

    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("Não foi possível ler a imagem"))
    }

    img.src = url
  })
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith("image/")
}
