import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'

const toBlob = async (webPath: string) => (await fetch(webPath)).blob()

/** Native iOS photo picker (multi-select). */
export async function pickFromLibrary(): Promise<Blob[]> {
  try {
    const res = await Camera.pickImages({ quality: 92, limit: 12 })
    return Promise.all(res.photos.map((p) => toBlob(p.webPath)))
  } catch (e) {
    if (String(e).toLowerCase().includes('cancel')) return []
    throw e
  }
}

export async function takePhoto(): Promise<Blob[]> {
  try {
    const p = await Camera.getPhoto({
      source: CameraSource.Camera,
      resultType: CameraResultType.Uri,
      quality: 92,
      correctOrientation: true,
    })
    return p.webPath ? [await toBlob(p.webPath)] : []
  } catch (e) {
    if (String(e).toLowerCase().includes('cancel')) return []
    throw e
  }
}
