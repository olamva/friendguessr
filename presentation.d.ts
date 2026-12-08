interface PresentationAvailability {
  readonly value: boolean;
  onchange: (() => void) | null;
}

declare class PresentationRequest {
  constructor(url: string);
  getAvailability(): Promise<PresentationAvailability>;
  start(): Promise<unknown>;
}
