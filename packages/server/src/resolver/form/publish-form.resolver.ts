import { BadRequestException, HttpStatus } from '@nestjs/common'

import { filterValidLogics } from '@heyform-inc/answer-utils'
import { Auth, FormGuard, Team, User } from '@decorator'
import { UpdateFormSchemasInput } from '@graphql'
import { helper, timestamp } from '@heyform-inc/utils'
import { TeamModel, UserModel } from '@model'
import { Args, Mutation, Resolver } from '@nestjs/graphql'
import { FormService, UserService } from '@service'
import { sanitizeFormDrafts } from '@utils'

@Resolver()
@Auth()
export class PublishFormResolver {
  constructor(
    private readonly formService: FormService,
    private readonly userService: UserService
  ) {}

  @Mutation(returns => Boolean)
  @FormGuard()
  async publishForm(
    @Team() team: TeamModel,
    @User() user: UserModel,
    @Args('input') input: UpdateFormSchemasInput
  ): Promise<boolean> {
    const form = await this.formService.findById(input.formId)

    if (form.version > input.version) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'invalid_draft_version',
        message: 'The version provided is not valid'
      })
    }

    const drafts = sanitizeFormDrafts(input.drafts)

    // 发布时校验：如果逻辑规则仍引用已删除的字段，拒绝发布
    if (helper.isValidArray(form.logics)) {
      const filteredLogics = filterValidLogics(drafts, form.logics)
      if (JSON.stringify(form.logics) !== JSON.stringify(filteredLogics)) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          error: 'stale_logic_references',
          message:
            'Some logic rules reference fields that no longer exist. Please save the draft first to clean up stale references.'
        })
      }
    }

    const updates: Record<string, any> = {
      fields: drafts,
      _drafts: JSON.stringify(drafts),
      fieldsUpdatedAt: timestamp(),
      version: input.version,
      'settings.active': true
    }

    if (!form.publishedAt) {
      updates.publishedAt = updates.fieldsUpdatedAt
    }

    if (helper.isValidArray(form.settings?.languages)) {
      this.formService.addTranslateQueue(input.formId, form.settings!.languages)
    }

    if (!user.hasPublishedForm) {
      await this.userService.update(user.id, {
        publishedFormAt: timestamp()
      })
    }

    return this.formService.update(input.formId, updates)
  }
}
