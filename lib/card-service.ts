type Storage = {
  getItemSync: (key: string) => string | null;
  setItemSync: (key: string, value: string) => void;
  removeItemSync: (key: string) => void;
};

type CardRecord = { frozen: boolean; freezeAttempts: number };

const recordKey = "expowallet.issuer.v1";

export function createIssuer(storage: Storage) {
  function readRecord(): CardRecord {
    const serialized = storage.getItemSync(recordKey);
    if (serialized === null) return { frozen: false, freezeAttempts: 0 };

    const record = JSON.parse(serialized);
    if (
      typeof record?.frozen !== "boolean" ||
      !Number.isSafeInteger(record.freezeAttempts) ||
      record.freezeAttempts < 0
    ) {
      throw new Error("Unreadable issuer record");
    }
    return record;
  }

  return {
    read: () => readRecord().frozen,
    change(desired: boolean, rejectFirst = true) {
      const current = readRecord();
      if (desired === current.frozen) return { confirmed: true, frozen: desired };

      const reject = rejectFirst && desired && current.freezeAttempts === 0;
      const next: CardRecord = {
        frozen: reject ? current.frozen : desired,
        freezeAttempts: current.freezeAttempts + Number(desired),
      };
      storage.setItemSync(recordKey, JSON.stringify(next));
      return { confirmed: !reject, frozen: next.frozen };
    },
    reset: () => storage.removeItemSync(recordKey),
  };
}
