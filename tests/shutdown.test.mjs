import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';

for (const scenario of ['success', 'timeout', 'failure']) {
  test(`Encerramento da API: ${scenario}`, {
    timeout: 10000,
  }, async (context) => {
    const child = fork(
      new URL('./fixtures/shutdown.mjs', import.meta.url),
      [scenario],
      {
        silent: true,
        execArgv: ['--import', 'tsx'],
      },
    );
    context.after(() => {
      if (child.exitCode === null) child.kill();
    });
    let output = '';
    let errors = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr.on('data', (chunk) => {
      errors += chunk;
    });
    const closed = once(child, 'close');
    const [port] = await once(child, 'message');
    const body = fetch(`http://127.0.0.1:${port}`).then((response) =>
      response.text(),
    );
    if (scenario === 'timeout') {
      await assert.rejects(body);
    } else {
      assert.equal(await body, 'startfinish');
    }
    const [code] = await closed;
    assert.equal(code, scenario === 'success' ? 0 : 1, errors);
    assert.doesNotMatch(output + errors, /fake-secret/);
    const logs = output
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.equal(logs.filter((log) => log.signal).length, 1);
    assert.equal(logs.find((log) => log.msg === 'listener').listening, false);
    assert.equal(
      logs.filter((log) => log.msg === 'cleanup').length,
      scenario === 'timeout' ? 0 : 1,
    );
    assert.equal(logs.at(-1).level, scenario === 'success' ? 30 : 50);
  });
}
