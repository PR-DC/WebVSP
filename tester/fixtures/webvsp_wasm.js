/**
 * @file WebVSP webvsp wasm test fixture
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/**
 * Startup-only WASM boundary fixture. GUI tests override the methods they exercise.
 */
class WEBVSP_WASM_FIXTURE {

  async init() {}
}

const fixture = new WEBVSP_WASM_FIXTURE();

export default fixture.init.bind(fixture);
