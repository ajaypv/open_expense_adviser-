import { Capacitor, registerPlugin } from '@capacitor/core'

export interface OcrLine {
  text: string
  left?: number
  top?: number
  right?: number
  bottom?: number
}

export interface OcrResult {
  text: string
  lines: OcrLine[]
  width?: number
  height?: number
}

interface OnDeviceOcrPlugin {
  status(): Promise<{ supported: boolean }>
  recognizeBase64(options: { base64: string }): Promise<OcrResult>
}

export const onDeviceOcrSupported = () => Capacitor.getPlatform() === 'android'
export const OnDeviceOcr = registerPlugin<OnDeviceOcrPlugin>('OnDeviceOcr')
