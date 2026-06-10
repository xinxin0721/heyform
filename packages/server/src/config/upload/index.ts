import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { promises as fs } from 'fs'
import { mkdirpSync, pathExistsSync } from 'fs-extra'
import { diskStorage } from 'multer'
import * as multerS3 from 'multer-s3'

import {
  S3_ACCESS_KEY_ID,
  S3_BUCKET,
  S3_ENDPOINT,
  S3_REGION,
  S3_SECRET_ACCESS_KEY,
  UPLOAD_DIR
} from '@environments'
import { helper, nanoid } from '@heyform-inc/utils'
import { sanitizeFilename } from '@utils'

let _s3Client: S3Client | null = null

function getS3Client(): S3Client | null {
  if (_s3Client) return _s3Client

  if (
    helper.isValid(S3_ENDPOINT) &&
    helper.isValid(S3_REGION) &&
    helper.isValid(S3_BUCKET) &&
    helper.isValid(S3_ACCESS_KEY_ID) &&
    helper.isValid(S3_SECRET_ACCESS_KEY)
  ) {
    _s3Client = new S3Client({
      endpoint: S3_ENDPOINT,
      region: S3_REGION,
      credentials: {
        accessKeyId: S3_ACCESS_KEY_ID,
        secretAccessKey: S3_SECRET_ACCESS_KEY
      }
    })
  }

  return _s3Client
}

export function getMulterStorage() {
  const s3 = getS3Client()

  if (s3) {
    return multerS3({
      s3,
      acl: 'public-read',
      bucket: S3_BUCKET,
      metadata: (req: any, file: any, cb: any) => {
        cb(null, { fieldName: file.fieldname })
      },
      key: (req: any, file: any, cb: any) => {
        cb(null, `${nanoid(12)}-${sanitizeFilename(file.originalname)}`)
      }
    })
  }

  return diskStorage({
    destination: (req: any, file: any, cb: any) => {
      const uploadPath = UPLOAD_DIR

      if (!pathExistsSync(uploadPath)) {
        mkdirpSync(uploadPath)
      }

      cb(null, uploadPath)
    },
    filename: (req: any, file: any, cb: any) => {
      cb(null, `${nanoid(12)}-${sanitizeFilename(file.originalname)}`)
    }
  })
}

/**
 * Remove an uploaded file from storage after post-upload validation fails.
 */
export async function removeUploadedFile(file: any): Promise<void> {
  if (file.key) {
    const s3 = getS3Client()
    if (s3) {
      await s3
        .send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: file.key }))
        .catch(() => {})
    }
  } else if (file.path) {
    await fs.unlink(file.path).catch(() => {})
  }
}
