import { BadRequestException, UseGuards } from '@nestjs/common'

import { FORM_ENCRYPTION_KEY } from '@environments'
import { OpenFormInput } from '@graphql'
import { EndpointAnonymousIdGuard } from '@guard'
import { timestamp } from '@heyform-inc/utils'
import { Args, Query, Resolver } from '@nestjs/graphql'
import { FormAnalyticService, FormService } from '@service'
import { aesEncryptObject } from '@utils'

@Resolver()
@UseGuards(EndpointAnonymousIdGuard)
export class OpenFormResolver {
  constructor(
    private readonly formService: FormService,
    private readonly formAnalyticService: FormAnalyticService
  ) {}

  @Query(returns => String)
  async openForm(@Args('input') input: OpenFormInput): Promise<string> {
    const form = await this.formService.findById(input.formId)

    if (!form) {
      throw new BadRequestException('The form does not exist')
    }

    this.formService.assertFormOpen(form)

    // Update form visit number
    await this.formAnalyticService.updateTotalVisits(form.id)

    return aesEncryptObject(
      {
        timestamp: timestamp()
      },
      FORM_ENCRYPTION_KEY
    )
  }
}
