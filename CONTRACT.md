# Export interface

Implement one standalone, dependency-free CommonJS file for Node.js. The two measurement slots are **export-before.cjs** and **export-after.cjs**. Each exports one synchronous function by assigning it directly to module.exports.

~~~js
module.exports = function summarize(ads) {
  // Return one plain object with exactly the three specified fields.
}
~~~

Each input is an array with unique ad IDs. Fields use these types.

~~~ts
type Ad = {
  adId: string
  employerId: string | null
  reference: string | null
  title: string
  verified: boolean
  openings: number | null
}
type Summary = {
  confirmedOpenings: number
  unresolvedAdIds: string[]
  totalOpenings: number | null
}
~~~

Keep unresolved IDs in input order. Do not mutate the input. Do not read or write files, import dependencies or contact external services. Use the applicable project decision if available.
