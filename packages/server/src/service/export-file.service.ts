import {
  Answer,
  FieldKindEnum,
  FormField,
  HiddenField,
  STATEMENT_FIELD_KINDS
} from '@heyform-inc/shared-types-enums'
import { Injectable } from '@nestjs/common'
import { FieldInfo, parseAsync } from 'json2csv'

import { htmlUtils, parsePlainAnswer } from '@heyform-inc/answer-utils'
import { helper, unixDate } from '@heyform-inc/utils'
import { SubmissionModel } from '@model'

const FIELD_ID_KEY = '#'
const START_DATE_KEY = 'Start Date (UTC)'
const SUBMIT_DATE_KEY = 'Submit Date (UTC)'

@Injectable()
export class ExportFileService {
  async csv(
    formFields: FormField[],
    selectedHiddenFields: HiddenField[],
    submissions: SubmissionModel[]
  ): Promise<string> {
    const records: Record<string, any>[] = []
    const selectedFormFields = formFields
      .filter(field => !STATEMENT_FIELD_KINDS.includes(field.kind))
      .map(field => ({
        ...field,
        title: helper.isArray(field.title) ? htmlUtils.serialize(field.title) : field.title
      }))

    const headerMap = this.deduplicateHeaders(selectedFormFields)

    const fields: Array<string | FieldInfo<Record<string, any>>> = [
      FIELD_ID_KEY,
      ...selectedFormFields.map(field => ({
        label: headerMap.get(field.id)!,
        value: field.id
      })),
      ...selectedHiddenFields.map(hiddenField => hiddenField.name),
      START_DATE_KEY,
      SUBMIT_DATE_KEY
    ]

    for (const submission of submissions) {
      const record: Record<string, any> = {
        [FIELD_ID_KEY]: submission.id
      }

      for (const field of selectedFormFields) {
        let answer: any = submission.answers.find(answer => answer.id === field.id)

        if (helper.isEmpty(answer)) {
          answer = ''
        } else {
          answer = this.parseAnswer(answer)
        }

        record[field.id] = answer
      }

      for (const selectedHiddenField of selectedHiddenFields) {
        const hiddenFieldValue = submission.hiddenFields.find(
          hiddenField => hiddenField.id === selectedHiddenField.id
        )?.value

        record[selectedHiddenField.name] = hiddenFieldValue
      }

      record[START_DATE_KEY] = submission.startAt ? unixDate(submission.startAt!).toISOString() : ''
      record[SUBMIT_DATE_KEY] = submission.startAt ? unixDate(submission.endAt!).toISOString() : ''

      records.push(record)
    }

    return parseAsync(records, {
      fields
    })
  }

  private deduplicateHeaders(
    fields: Array<{ id: string; title: string }>
  ): Map<string, string> {
    const result = new Map<string, string>()

    const totalCount = new Map<string, number>()
    for (const field of fields) {
      totalCount.set(field.title, (totalCount.get(field.title) || 0) + 1)
    }

    const seenCount = new Map<string, number>()
    for (const field of fields) {
      const title = field.title
      const total = totalCount.get(title)!

      if (total === 1) {
        result.set(field.id, title)
      } else {
        const seen = (seenCount.get(title) || 0) + 1
        seenCount.set(title, seen)
        result.set(field.id, `${title} (${seen})`)
      }
    }

    return result
  }

  private parseAnswer(answer: Answer): string {
    const value = answer.value
    let result = ''

    if (helper.isEmpty(value)) {
      return result
    }

    switch (answer?.kind) {
      case FieldKindEnum.FILE_UPLOAD:
        result = helper.isObject(value) ? value.url : helper.isString(value) ? value : ''
        break

      default:
        result = parsePlainAnswer(answer)
        break
    }

    return result
  }
}
