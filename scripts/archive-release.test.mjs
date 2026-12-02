import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { archiveRelease } from './archive-release.mjs'

let root

function writeBuildInputs(version) {
  for (const directory of ['', 'dist', 'dist-qa']) {
    mkdirSync(join(root, directory), { recursive: true })
    writeFileSync(
      join(root, directory, 'manifest.json'),
      JSON.stringify({ version }),
    )
  }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'seasonscope-release-'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

it('keeps both build variants for each extension version', () => {
  for (const version of ['0.0.1', '0.0.2']) {
    writeBuildInputs(version)
    for (const variant of ['dist', 'dist-qa']) {
      writeFileSync(join(root, variant, 'fixture.txt'), `${variant} ${version}`)
    }
    expect(archiveRelease(root)).toEqual([
      `releases/${version}`,
      `releases-qa/${version}`,
    ])
  }

  for (const version of ['0.0.1', '0.0.2']) {
    expect(
      readFileSync(join(root, 'releases', version, 'fixture.txt'), 'utf8'),
    ).toBe(`dist ${version}`)
    expect(
      readFileSync(join(root, 'releases-qa', version, 'fixture.txt'), 'utf8'),
    ).toBe(`dist-qa ${version}`)
  }
})

it('keeps an existing archive intact if either version path is occupied', () => {
  writeBuildInputs('0.0.1')
  const existing = join(root, 'releases-qa', '0.0.1')
  mkdirSync(existing, { recursive: true })
  writeFileSync(join(existing, 'keep.txt'), 'existing QA')

  expect(() => archiveRelease(root)).toThrow('already exists')
  expect(readFileSync(join(existing, 'keep.txt'), 'utf8')).toBe('existing QA')
  expect(existsSync(join(root, 'releases', '0.0.1'))).toBe(false)
})

it('rejects a mismatched pair before reserving archive folders', () => {
  writeBuildInputs('0.0.1')
  writeFileSync(join(root, 'dist-qa', 'manifest.json'), '{"version":"0.0.2"}')
  expect(() => archiveRelease(root)).toThrow('dist-qa does not match')
  expect(existsSync(join(root, 'releases'))).toBe(false)
  expect(existsSync(join(root, 'releases-qa'))).toBe(false)
})
