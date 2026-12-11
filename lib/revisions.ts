export function revisionKind(value: unknown) {
  return value === "redo" ? "redo" : value === "revise" || value === "rework" ? "revise" : null;
}

export function revisionAction(value: unknown) {
  return revisionKind(value) === "redo" ? "重做" : "修改";
}
