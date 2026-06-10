import { Process, Processor } from '@nestjs/bull'

import { FormService } from '../service/form.service'
import { SubmissionService } from '../service/submission.service'

import { BaseQueue } from '../queue/base.queue'

@Processor('DeleteFormInTrashSchedule')
export class DeleteFormInTrashSchedule extends BaseQueue {
  constructor(
    private readonly formService: FormService,
    private readonly submissionService: SubmissionService
  ) {
    super()
  }

  @Process()
  async deleteFormInTrash(): Promise<any> {
    const forms = await this.formService.findAllInTrash()

    if (forms.length > 0) {
      const formIds = forms.map(row => row.id)
      await this.formService.delete(formIds)
      await this.submissionService.deleteAll(formIds)
    }
  }
}
