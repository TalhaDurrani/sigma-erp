export function jsonSafe<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, item) => {
      if (item && typeof item === "object" && item.constructor?.name === "Decimal") {
        return item.toString();
      }
      return item;
    })
  ) as T;
}
