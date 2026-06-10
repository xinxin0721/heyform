import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { extname } from 'path'
import { unlink } from 'fs/promises'

import { getMulterStorage } from '@config'
import {
  APP_HOMEPAGE_URL,
  S3_ACCESS_KEY_ID,
  S3_BUCKET,
  S3_ENDPOINT,
  S3_PUBLIC_URL,
  S3_REGION,
  S3_SECRET_ACCESS_KEY,
  UPLOAD_FILE_SIZE,
  UPLOAD_FILE_TYPES
} from '@environments'
import { helper, sanitizeFilename } from '@heyform-inc/utils'

const BLOCKED_UPLOAD_EXTENSIONS = new Set(['.svg', '.svgz'])
const BLOCKED_UPLOAD_MIME_TYPES = new Set(['image/svg+xml', 'application/svg+xml'])

@Controller()
export class UploadController {
  @Post('/api/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: UPLOAD_FILE_SIZE
      },
      fileFilter: (req: any, file: any, cb: any) => {
        const extension = extname(file.originalname).toLowerCase()
        const mimeType = String(file.mimetype || '').toLowerCase()

        if (BLOCKED_UPLOAD_EXTENSIONS.has(extension)) {
          cb(new BadRequestException('SVG files are not allowed'), false)
          return
        }

        if (BLOCKED_UPLOAD_MIME_TYPES.has(mimeType)) {
          cb(new BadRequestException('SVG files are not allowed'), false)
          return
        }

        if (!UPLOAD_FILE_TYPES.includes(mimeType)) {
          cb(
            new BadRequestException(`Unsupported file type: ${extension || mimeType}`),
            false
          )
          return
        }

        // Attach sanitized filename for storage engines to use
        file._safeName = sanitizeFilename(file.originalname)

        cb(null, true)
      },
      storage: getMulterStorage()
    })
  )
  async index(@UploadedFile() file: any): Promise<{ filename: string; url: string; size: number }> {
    if (!file) {
      throw new BadRequestException('No file uploaded')
    }

    const safeName: string = file._safeName || sanitizeFilename(file.originalname)

    // Reject empty files after multer finishes streaming (reliable size check).
    // The file has already been written to storage, so clean it up first.
    if (!file.size || file.size === 0) {
      await cleanupUploadedFile(file)
      throw new BadRequestException('Empty files are not allowed')
    }

    let url: string =
      APP_HOMEPAGE_URL.replace(/\/+$/, '') + `/static/upload/${encodeURIComponent(file.filename)}`

    if (file.location) {
      if (helper.isValid(S3_PUBLIC_URL)) {
        url = `${S3_PUBLIC_URL.replace(/\/+$/, '')}/${file.key}`
      } else {
        url = file.location
      }
    }

    return {
      filename: safeName,
      size: file.size,
      url
    }
  }
}

/**
 * Best-effort cleanup for a file that was persisted by multer but later
 * rejected (e.g. because it turned out to be empty after streaming).
 */
async function cleanupUploadedFile(file: any): Promise<void> {
  try {
    if (file.location) {
      // S3 — delete the object
      const s3 = new S3Client({
        endpoint: S3_ENDPOINT,
        region: S3_REGION,
        credentials: {
          accessKeyId: S3_ACCESS_KEY_ID,
          secretAccessKey: S3_SECRET_ACCESS_KEY
        }
      })
      await s3.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: file.key }))
    } else if (file.path) {
      // Local disk
      await unlink(file.path)
    }
  } catch {
    // Best-effort — log nothing; the controller is already throwing.
  }
}
