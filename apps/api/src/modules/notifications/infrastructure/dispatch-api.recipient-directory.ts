import type { DispatchApi } from "../../dispatch/index.js";
import type { RecipientDirectory } from "../domain/ports/recipient-directory.js";

export class DispatchApiRecipientDirectory implements RecipientDirectory {
  constructor(private readonly dispatch: DispatchApi) {}

  availableCouriers(): Promise<string[]> {
    return this.dispatch.availableCourierIds();
  }
}
