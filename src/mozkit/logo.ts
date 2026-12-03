/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * The MozKit ASCII wordmark below is reproduced from the README of
 * MozKit by the Mozilla Campus Club of SLIIT
 * (https://github.com/Mozilla-Campus-Club-of-SLIIT/mozkit), which is licensed
 * under the Mozilla Public License 2.0. It is kept in this separate file so
 * the MPL-2.0 terms apply to it file-by-file; the rest of FOXTERM is original.
 * The challenge brief explicitly invites displaying this logo.
 */

/** MozKit wordmark (without the "////" decorations, which FOXTERM renders). */
export const MOZKIT_LOGO_LINES: readonly string[] = [
  '██████  ██████  ███████ ███████  ███████████████  ████     ██████  ████  ████ ████ ████',
  '██████  ██████  ███████ ███████  ███████████████  ████   ██████    ████  ████ ████ ████',
  '█  ████  █████  ████       ████          ███████  ████  █████      ████       ████',
  '██  ████  ████  ████       ████      ███████      ████ ████        ████       ████',
  '███  ███  ████  ████       ████   ██████          ████  █████      ████       ████',
  '████  █   ████  ███████ ███████  ███████████████  ████   ██████    ████       ████',
  '████      ████  ███████ ███████  ███████████████  ████     ██████  ████       ████',
];

/** MozKit's signature accent colour (from internal/assets/theme.go). */
export const MOZKIT_ORANGE = '#ff4b0c';
export const MOZKIT_GRAY = '#888888';

export const MOZKIT_REPO_URL = 'https://github.com/Mozilla-Campus-Club-of-SLIIT/mozkit';
export const SLIIT_MOZILLA_URL = 'https://sliitmozilla.org/';

/** MozKit shows a `mozkit://<codename>/<version>/` breadcrumb in its header. */
export const MOZKIT_CODENAME = 'तुर';
export const MOZKIT_VERSION = '0.1.0';
export function mozkitBreadcrumb(...location: string[]): string {
  return `mozkit://${MOZKIT_CODENAME}/${MOZKIT_VERSION}/${location.join('/')}`;
}
