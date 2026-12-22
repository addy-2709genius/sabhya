/** Splits a rule such as "channel=instagram&format=post". Industry names contain " & ", so only a joining "&" counts. */
export const rulesOf = (when: string) => when.split(/&(?=[a-z]+=)/);
