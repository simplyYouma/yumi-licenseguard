import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * La version du paquet est écrite en trois endroits que rien ne relie :
 * package.json (le TypeScript), tauri/Cargo.toml (le crate Rust) et le
 * CHANGELOG. Du 04 au 24/09/2026, quatre tags sont partis avec un crate resté
 * en 2.21.0, et le CHANGELOG annoncé par le README n'existait pas. Ce test
 * casse au moment du tag, pas trois semaines plus tard dans la flotte.
 */

const racine = resolve(__dirname, '..');
const lire = (chemin: string): string => readFileSync(resolve(racine, chemin), 'utf8');

const versionDuPaquet = (JSON.parse(lire('package.json')) as { version: string }).version;

function versionDuCrate(): string | null {
    const paquet = lire('tauri/Cargo.toml').split(/^\[/m).find((bloc) => bloc.startsWith('package]'));
    return paquet?.match(/^version\s*=\s*"([^"]+)"/m)?.[1] ?? null;
}

function versionDuVerrouRust(): string | null {
    const bloc = lire('tauri/Cargo.lock').split('[[package]]').find((b) => /name = "yumi-licenseguard"/.test(b));
    return bloc?.match(/version = "([^"]+)"/)?.[1] ?? null;
}

describe('la version du paquet', () => {
    it('est la même pour le TypeScript et pour le crate Rust', () => {
        expect(versionDuCrate()).toBe(versionDuPaquet);
    });

    it('est la même dans le verrou du crate', () => {
        expect(versionDuVerrouRust()).toBe(versionDuPaquet);
    });

    it('a son entrée dans le CHANGELOG', () => {
        const entrees = [...lire('CHANGELOG.md').matchAll(/^## (\d+\.\d+\.\d+)\b/gm)].map((m) => m[1]);
        expect(entrees).toContain(versionDuPaquet);
        expect(entrees[0]).toBe(versionDuPaquet);
    });
});
