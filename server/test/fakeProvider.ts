import type { OcrProvider, OcrWord, ProviderInput, ProviderOutput } from '../src/ocr/types.js';

/** 테스트 전용 가짜 OCR. 실제 서버는 항상 CLOVA OCR 을 사용한다 */
export class FakeOcrProvider implements OcrProvider {
  readonly name = 'fake';
  calls = 0;
  constructor(
    private readonly respond: (input: ProviderInput, call: number) => OcrWord[] | Promise<OcrWord[]> = () => [],
  ) {}

  async recognize(input: ProviderInput): Promise<ProviderOutput> {
    const words = await this.respond(input, this.calls++);
    return { words, billedUnits: 1 };
  }
}
