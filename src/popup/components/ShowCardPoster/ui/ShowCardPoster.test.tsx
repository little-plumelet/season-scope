// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ShowCardPoster } from './ShowCardPoster'

afterEach(cleanup)

it.each([
  'http://static.tvmaze.com/poster.jpg',
  'https://static.tvmaze.com.example.org/poster.jpg',
  'https://example.org/poster.jpg',
])('does not request a previously saved poster at %s', (posterUrl) => {
  render(<ShowCardPoster title="Example" posterUrl={posterUrl} />)
  expect(screen.queryByRole('img')).toBeNull()
})
