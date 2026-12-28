# Demo video script

Target: 2 minutes 30 seconds, screen recording with voice. Audience: recruiters for AI, full stack and backend roles.

## Before recording

- The concierge must be on where you record. Send one message first, so the API is warm.
- Rehearse the three messages. The model can answer differently each time, so record again instead of narrating something the screen does not show.
- Each address has 5 messages per minute and 40 per day.
- Use a clean browser window. Do not show environment variables, dashboards with keys or personal data.

## Script

| Time      | On screen                                                              | Narration                                                                                                                                                                                    |
| --------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00–0:15 | Home page                                                              | "This is MacroDetails, a gift assistant over a curated marketplace of local artisans in Campeche. I built it end to end. The vendors and products are demo data."                            |
| 0:15–0:30 | Catalog: apply a price filter, open a product                          | "Underneath there is a normal store: filters, search and a price that updates with the options. Web and API share the same Zod contracts."                                                   |
| 0:30–1:00 | `/concierge`: "Un regalo de cumpleaños para mi mamá por menos de $600" | "I ask in Spanish. You can see the agent working: it searches the catalog with tools. Every card is a real product, checked in code against my budget."                                      |
| 1:00–1:20 | "Es alérgica a las nueces"                                             | "Allergies are exact filters, not similarity search, because embeddings do not understand negation."                                                                                         |
| 1:20–1:35 | "Lo necesito para mañana"                                              | "The date is a limit too. If something cannot be ready in time, it is not offered."                                                                                                          |
| 1:35–2:00 | README architecture diagram                                            | "Next.js and NestJS on Vercel, MongoDB Atlas for data and vectors, Voyage for embeddings and Claude with my own agent loop. Each turn has a step limit, a rate limit and a daily spend cap." |
| 2:00–2:20 | README latest eval result, then the run in GitHub Actions              | "Thirty scenarios check the replies with code. The last run passed 28 of 30, for about two cents. The two failures asked for more details instead of recommending."                          |
| 2:20–2:30 | Repository home                                                        | "The code, the decisions and what I learned are in the README. Next is checkout with Stripe in test mode."                                                                                   |

## GIF

Record only the 0:30–1:20 part, without voice, under 20 seconds after cutting the waiting time. Save it as `docs/demo.gif` and link it in the Demo section of the README.
