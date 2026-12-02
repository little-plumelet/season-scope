import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

function readVersion(directory) {
  return JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'))
    .version
}

export function archiveRelease(root) {
  const version = readVersion(root)
  if (
    typeof version !== 'string' ||
    !/^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){0,3}$/.test(version) ||
    version.split('.').some((part) => Number(part) > 65535) ||
    version.split('.').every((part) => part === '0')
  ) {
    throw new Error('manifest.json must contain a valid extension version.')
  }

  const variants = [
    { source: 'dist', archive: 'releases' },
    { source: 'dist-qa', archive: 'releases-qa' },
  ]
  for (const { source } of variants) {
    if (readVersion(join(root, source)) !== version) {
      throw new Error(`${source} does not match manifest version ${version}.`)
    }
  }

  const reserved = []
  try {
    for (const { archive } of variants) {
      mkdirSync(join(root, archive), { recursive: true })
      const destination = join(root, archive, version)
      try {
        mkdirSync(destination)
      } catch (error) {
        if (error.code === 'EEXIST') {
          throw new Error(
            `${archive}/${version} already exists. Increase the extension version in manifest.json.`,
            { cause: error },
          )
        }
        throw error
      }
      reserved.push(destination)
    }
    for (const [index, { source }] of variants.entries()) {
      cpSync(join(root, source), reserved[index], { recursive: true })
    }
  } catch (error) {
    for (const destination of reserved) {
      rmSync(destination, { recursive: true, force: true })
    }
    throw error
  }
  return variants.map(({ archive }) => `${archive}/${version}`)
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const paths = archiveRelease(join(import.meta.dirname, '..'))
    for (const path of paths) console.log(`Archived ${path}`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
