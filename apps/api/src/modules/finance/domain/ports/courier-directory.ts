export interface CourierDirectory {
  isCourier(accountId: string): Promise<boolean>;
}

export const COURIER_DIRECTORY = Symbol("COURIER_DIRECTORY");
