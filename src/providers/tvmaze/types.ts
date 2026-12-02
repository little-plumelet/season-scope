type TvmazeImage = {
  medium: string | null
  original: string | null
}

type TvmazeOutlet = {
  name: string
}

export type TvmazeShowResponse = {
  id: number
  name: string
  premiered: string | null
  status: string | null
  image: TvmazeImage | null
  network?: TvmazeOutlet | null
  webChannel?: TvmazeOutlet | null
  language?: string | null
  genres?: string[]
  externals: {
    imdb: string | null
    thetvdb: number | null
  } | null
  summary?: string | null
}

export type TvmazeSearchResponse = Array<{
  score: number
  show: TvmazeShowResponse
}>

export type TvmazeSeasonResponse = {
  id: number
  number: number
  premiereDate: string | null
  endDate: string | null
  episodeOrder: number | null
}
