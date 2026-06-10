import { BadRequestException, HttpStatus } from '@nestjs/common'

import { filterValidLogics } from '@heyform-inc/answer-utils'
import { Auth, FormGuard } from '@decorator'
import { FormSchemasType, UpdateFormSchemasInput } from '@graphql'
import { timestamp } from '@heyform-inc/utils'
import { Args, Mutation, Resolver } from '@nestjs/graphql'
import { FormService } from '@service'
import { sanitizeFormDrafts } from '@utils'

@Resolver()
@Auth()
export class UpdateFormSchemasResolver {
  constructor(private readonly formService: FormService) {}

  @Mutation(returns => FormSchemasType)
  @FormGuard()
  async updateFormSchemas(@Args('input') input: UpdateFormSchemasInput): Promise<FormSchemasType> {
    const form = await this.formService.findById(input.formId)

    if (form.version > input.version) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'invalid_draft_version',
        message: 'The version provided is not valid'
      })
    }

    const drafts = sanitizeFormDrafts(input.drafts)

    const updates: Record<string, any> = {
      _drafts: JSON.stringify(drafts),
      fieldsUpdatedAt: timestamp(),
      version: input.version + 1
    }

    // 保存草稿时清理引用了已删除字段的逻辑规则
    const filteredLogics = filterValidLogics(drafts, form.logics)
    if (JSON.stringify(form.logics || []) !== JSON.stringify(filteredLogics)) {
      updates.logics = filteredLogics
    }

    await this.formService.update(input.formId, updates)

    return {
      drafts,
      version: updates.version,
      canPublish: JSON.stringify(form) !== updates._drafts
    }
  }
}
