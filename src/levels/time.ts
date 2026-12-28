/** Time of day in minutes since midnight; hours past 24 are the next morning */
export const at = (hours: number, minutes = 0) => hours * 60 + minutes
