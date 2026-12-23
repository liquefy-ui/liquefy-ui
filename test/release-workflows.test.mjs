import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const root = new URL('..', import.meta.url)
const workflow = (name) => readFileSync(new URL(`.github/workflows/${name}`, root), 'utf8')

// Nothing fails loudly when this chain breaks: renaming CI, the version branch
// or release.yml leaves the auto release silently doing nothing, and the next
// release just waits for a press nobody knows is needed.
describe('auto release', () => {
  const autoRelease = workflow('auto-release.yml')

  it('waits on CI by the name CI actually has', () => {
    expect(workflow('ci.yml')).toMatch(/^name: CI$/m)
    expect(autoRelease).toMatch(/workflow_run:\s*\n\s*workflows: \[CI\]\s*\n\s*types: \[completed\]\s*\n\s*branches: \[rc\]/)
  })

  it('only acts on a green push to rc', () => {
    expect(autoRelease).toContain("github.event.workflow_run.event == 'push'")
    expect(autoRelease).toContain("github.event.workflow_run.conclusion == 'success'")
  })

  it('recognises the branch the version workflow opens its pull request from', () => {
    expect(workflow('version.yml')).toContain('--head changeset-release/rc')
    expect(autoRelease).toContain('.head.ref == "changeset-release/rc"')
  })

  it('dispatches the workflow npm trusts, on rc', () => {
    expect(workflow('release.yml')).toMatch(/^\s*workflow_dispatch:/m)
    expect(autoRelease).toContain('gh workflow run release.yml --ref rc')
  })

  it('holds no publishing credentials of its own', () => {
    expect(autoRelease).not.toMatch(/^\s*id-token:/m)
    expect(autoRelease).not.toContain('NODE_AUTH_TOKEN')
  })
})
