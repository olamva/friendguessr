declare class PresentationRequest {
  constructor(url: string);
  start(): Promise<unknown>;
}
