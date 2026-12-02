import { afterEach, describe, expect, it, vi } from 'vitest'

import { TvmazeClient, TvmazeError, mapTvmazeStatus } from '../client'

const show = {
  id: 44933,
  name: ' Severance ',
  premiered: '2022-02-18',
  status: 'Running',
  image: {
    medium: 'https://static.tvmaze.com/uploads/images/medium_portrait/1.jpg',
    original:
      'https://static.tvmaze.com/uploads/images/original_untouched/1.jpg',
  },
  externals: { imdb: 'tt11280740', thetvdb: 371980 },
  summary: '<p>Ignored HTML</p>',
}

const season = {
  id: 3,
  number: 3,
  premiereDate: null,
  endDate: null,
  episodeOrder: null,
}

function jsonResponse(payload: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
}

afterEach(() => vi.useRealTimers())

describe('TvmazeClient', () => {
  it('uses the trusted poster when the preferred URL has an unapproved origin', async () => {
    const client = new TvmazeClient({
      fetch: vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse({
          ...show,
          image: {
            ...show.image,
            original: 'https://example.com/poster.png',
          },
        }),
      ),
    })
    const result = await client.getShow('44933')
    expect(result.posterUrl).toBe(show.image.medium)
    expect(result.posterOriginalUrl).toBeUndefined()
  })

  it('binds the browser fetch implementation to globalThis', async () => {
    const originalFetch = globalThis.fetch
    const receiver = vi.fn()
    globalThis.fetch = function (this: typeof globalThis) {
      receiver(this)
      return Promise.resolve(jsonResponse(show))
    }

    try {
      const client = new TvmazeClient()
      await client.getShow('44933')
      expect(receiver).toHaveBeenCalledWith(globalThis)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('searches the exact endpoint and normalizes provider data', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse([{ score: 1, show }]))
    const client = new TvmazeClient({ fetch: fetchMock })

    await expect(client.searchShows('The Bear')).resolves.toEqual([
      {
        provider: 'tvmaze',
        providerId: '44933',
        title: 'Severance',
        score: 1,
        premiered: '2022-02-18',
        status: 'running',
        posterUrl:
          'https://static.tvmaze.com/uploads/images/original_untouched/1.jpg',
        posterMediumUrl:
          'https://static.tvmaze.com/uploads/images/medium_portrait/1.jpg',
        posterOriginalUrl:
          'https://static.tvmaze.com/uploads/images/original_untouched/1.jpg',
        externalIds: { imdb: 'tt11280740', tvdb: 371980 },
      },
    ])
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.tvmaze.com/search/shows?q=The%20Bear',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    )
  })

  it('keeps same-name results separate with scores and disambiguation data', async () => {
    const first = {
      ...show,
      id: 10,
      name: 'The Office',
      network: { name: 'BBC Two' },
      webChannel: null,
      language: 'English',
      genres: ['Comedy'],
    }
    const second = {
      ...show,
      id: 20,
      name: 'The Office',
      network: { name: 'NBC' },
      webChannel: null,
      language: 'English',
      genres: ['Comedy', 'Romance'],
    }
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse([
        { score: 0.9, show: first },
        { score: 0.8, show: second },
      ]),
    )
    const client = new TvmazeClient({ fetch: fetchMock })

    await expect(client.searchShows('The Office')).resolves.toMatchObject([
      { providerId: '10', title: 'The Office', score: 0.9, network: 'BBC Two' },
      { providerId: '20', title: 'The Office', score: 0.8, network: 'NBC' },
    ])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('loads show and seasons without consulting episodes', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(show))
      .mockResolvedValueOnce(jsonResponse([season]))
    const client = new TvmazeClient({ fetch: fetchMock })

    const result = await client.getDiscoverySnapshot(
      '44933',
      '2026-11-11',
      '2026-11-11T12:00:00.000Z',
    )

    expect(result.nextSeason?.number).toBe(3)
    expect(result.state).toBe('SEASON_LISTED_DATE_TBA')
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://api.tvmaze.com/shows/44933',
      'https://api.tvmaze.com/shows/44933/seasons',
    ])
  })

  it('uses only season.premiereDate, never an episode airdate', async () => {
    const laterEpisode = {
      season: 2,
      number: 5,
      airdate: '2027-01-20',
    }
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(show))
      .mockResolvedValueOnce(
        jsonResponse([
          { ...season, id: 1, number: 1, premiereDate: '2025-01-01' },
          { ...season, id: 2, number: 2, premiereDate: '2027-01-01' },
        ]),
      )
    const client = new TvmazeClient({ fetch: fetchMock })

    const result = await client.getDiscoverySnapshot(
      '44933',
      '2026-11-11',
      '2026-11-11T12:00:00.000Z',
    )

    expect(result.nextSeason?.premiereDate).toBe('2027-01-01')
    expect(result.nextSeason?.premiereDate).not.toBe(laterEpisode.airdate)
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://api.tvmaze.com/shows/44933',
      'https://api.tvmaze.com/shows/44933/seasons',
    ])
  })

  it('retries a short 429 and succeeds', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('', { status: 429, headers: { 'Retry-After': '1' } }),
      )
      .mockResolvedValueOnce(jsonResponse(show))
    const sleep = vi.fn().mockResolvedValue(undefined)
    const client = new TvmazeClient({ fetch: fetchMock, sleep })

    await expect(client.getShow('44933')).resolves.toMatchObject({
      providerId: '44933',
    })
    expect(sleep).toHaveBeenCalledWith(1_000)
  })

  it('defers a long Retry-After instead of sleeping in the worker', async () => {
    const now = new Date('2026-11-11T12:00:00.000Z')
    const client = new TvmazeClient({
      fetch: vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          new Response('', { status: 429, headers: { 'Retry-After': '60' } }),
        ),
      now: () => now,
    })

    await expect(client.getShow('1')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      retryAt: '2026-11-11T12:01:00.000Z',
    })
  })

  it.each([
    [404, 'NOT_FOUND'],
    [400, 'INVALID_RESPONSE'],
  ] as const)('maps HTTP %s to %s', async (status, code) => {
    const client = new TvmazeClient({
      fetch: vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response('', { status })),
    })
    await expect(client.getShow('1')).rejects.toMatchObject({ code })
  })

  it('rejects invalid JSON and invalid payloads', async () => {
    const invalidJson = new TvmazeClient({
      fetch: vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response('{', { status: 200 })),
    })
    const invalidPayload = new TvmazeClient({
      fetch: vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ id: 1 })),
    })

    await expect(invalidJson.getShow('1')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    })
    await expect(invalidPayload.getShow('1')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    })
  })

  it('retries network failures and reports exhaustion', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError('offline'))
    const client = new TvmazeClient({
      fetch: fetchMock,
      sleep: vi.fn().mockResolvedValue(undefined),
    })

    await expect(client.getShow('1')).rejects.toMatchObject({
      code: 'NETWORK',
      message: 'offline',
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('retries transient server failures to exhaustion', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('', { status: 500 }))
    const client = new TvmazeClient({
      fetch: fetchMock,
      sleep: vi.fn().mockResolvedValue(undefined),
    })

    await expect(client.getShow('1')).rejects.toMatchObject({
      code: 'NETWORK',
      message: 'TVmaze retry limit reached.',
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('aborts a timed-out request', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          )
        }),
    )
    const client = new TvmazeClient({ fetch: fetchMock, timeoutMs: 50 })
    const request = client.getShow('1')
    const rejection = expect(request).rejects.toMatchObject({ code: 'TIMEOUT' })

    await vi.advanceTimersByTimeAsync(50)
    await rejection
  })
})

describe('mapTvmazeStatus', () => {
  it.each([
    ['Ended', 'ended'],
    ['Running', 'running'],
    ['To Be Determined', 'running'],
    ['In Development', 'unknown'],
    [null, 'unknown'],
  ] as const)('maps %s conservatively', (input, output) => {
    expect(mapTvmazeStatus(input)).toBe(output)
  })

  it('turns adapter failures into persisted-safe check errors', () => {
    expect(
      new TvmazeError('NOT_FOUND', 'missing').toRadarCheckError(
        '2026-11-11T12:00:00.000Z',
      ),
    ).toEqual({
      code: 'NOT_FOUND',
      message: 'missing',
      occurredAt: '2026-11-11T12:00:00.000Z',
    })
  })
})
