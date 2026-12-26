const { execFileSync, spawnSync } = require('node:child_process')
const { existsSync } = require('node:fs')
const { join } = require('node:path')

const setting = 'orca.macSigningIdentity'

function localMacSigning(root, appId) {
  if (process.platform !== 'darwin' || !existsSync(join(root, '.git'))) {
    return null
  }
  const config = spawnSync('git', ['config', '--local', '--get-all', setting], {
    cwd: root,
    encoding: 'utf8'
  })
  if (config.status === 1) {
    return null
  }
  const identity = config.stdout?.replace(/\r?\n$/, '').toUpperCase()
  if (config.status !== 0 || !identity || !/^[A-F0-9]{40}$/.test(identity)) {
    throw new Error(
      `Expected a single 40-digit certificate fingerprint in git config --local ${setting}`
    )
  }

  // Self-signed identities can sign locally without installing a trusted root.
  const identities = execFileSync('/usr/bin/security', ['find-identity', '-p', 'codesigning'], {
    encoding: 'utf8'
  })
  const record = identities.split('\n').find((line) => line.trim().split(/\s+/)[1] === identity)
  if (!record || /CSSMERR_(?!TP_NOT_TRUSTED)/.test(record)) {
    throw new Error(`The signing identity pinned by ${setting} is missing or unusable.`)
  }

  return {
    identity,
    async sign(options) {
      const { default: sign } = await import('./sign-mac-app.mjs')
      await sign({ ...options, identity, preAutoEntitlements: false })
      execFileSync('/usr/bin/codesign', [
        '--verify',
        '--deep',
        '--strict',
        `-R=identifier "${appId}" and certificate leaf = H"${identity}"`,
        options.app
      ])
      console.log(`[mac-sign] verified pinned identity for ${appId}`)
    }
  }
}

module.exports = { localMacSigning }
