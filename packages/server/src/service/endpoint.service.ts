import { CaptchaKindEnum, FieldKindEnum } from '@heyform-inc/shared-types-enums'
import { BadRequestException, Injectable } from '@nestjs/common'

import {
  AKISMET_KEY,
  APP_HOMEPAGE_URL,
  FORM_ENCRYPTION_KEY,
  GOOGLE_RECAPTCHA_SECRET
} from '@environments'
import { helper, timestamp } from '@heyform-inc/utils'
import { aesDecryptObject, akismet, isFormOutsideTimeWindow, recaptcha } from '@utils'
import { Logger } from '@utils'
import { FormModel } from '@model'

interface VerifySpamOptions {
  answers: any[]
  ip?: string
  userAgent?: string
}

@Injectable()
export class EndpointService {
  private readonly logger!: Logger

  constructor() {
    this.logger = new Logger('EndpointService')
  }

  /**
   * Validates that a form is open for public interaction.
   * Throws BadRequestException if the form is not open for any of these reasons:
   * - Form does not exist
   * - Form is suspended
   * - Form is not active (settings.active !== true)
   * - Form has not yet opened (enableExpirationDate && now < enabledAt)
   * - Form has already closed (enableExpirationDate && now > closedAt)
   */
  validateFormOpen(form: FormModel | null | undefined): asserts form is FormModel {
    if (!form) {
      throw new BadRequestException('The form does not exist')
    }

    if (form.suspended) {
      throw new BadRequestException('The form is suspended')
    }

    if (form.settings.active !== true) {
      throw new BadRequestException('The form does not active')
    }

    if (isFormOutsideTimeWindow(form.settings)) {
      const now = timestamp()

      if (now < form.settings.enabledAt) {
        throw new BadRequestException('The form is not open yet')
      }

      throw new BadRequestException('The form has closed')
    }
  }

  decryptToken(token: string): Record<string, any> {
    let obj: Record<string, any>

    try {
      obj = aesDecryptObject(token, FORM_ENCRYPTION_KEY)
    } catch (err) {
      this.logger.error(err)
    }

    if (helper.isEmpty(obj)) {
      throw new BadRequestException('Invalid form token')
    }

    return obj
  }

  async antiBotCheck(captchaKind: CaptchaKindEnum, input: any): Promise<void> {
    let result: any

    switch (captchaKind) {
      case CaptchaKindEnum.GOOGLE_RECAPTCHA:
        result = await this.verifyRecaptcha(input.recaptchaToken)
        break
    }

    if (helper.isEmpty(result)) {
      throw new BadRequestException('Failed to pass the bot-detection check')
    }
  }

  public async verifySpam({ answers, ip, userAgent }: VerifySpamOptions): Promise<boolean> {
    // Only verify input fields
    const fields = answers.filter(
      answer => answer.kind === FieldKindEnum.SHORT_TEXT || answer.kind === FieldKindEnum.LONG_TEXT
    )

    if (fields.length < 1) {
      return false
    }

    return await akismet.verifySpam(fields.map(field => field.value).join('\n'), {
      key: AKISMET_KEY,
      url: APP_HOMEPAGE_URL,
      ip,
      userAgent
    })
  }

  async verifyRecaptcha(token: string): Promise<any> {
    return recaptcha.verifyRecaptcha(token, {
      secret: GOOGLE_RECAPTCHA_SECRET
    })
  }
}
