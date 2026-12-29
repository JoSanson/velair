import { describe, expect, it } from 'vitest';
import { historySpacesForProfile } from './history';

const state = {
  spaces: {
    me: { id: 'me' },
    side: { id: 'side', profileId: null },
    client: { id: 'client', profileId: 'p-client' },
    clientB: { id: 'clientB', profileId: 'p-client' },
    incognito: { id: 'incognito', profileId: 'p-private' },
  },
  profiles: {
    'p-client': { id: 'p-client', name: 'Client' },
    'p-idle': { id: 'p-idle', name: 'Idle' },
    'p-private': { id: 'p-private', name: 'Client', ephemeral: true },
  },
};

describe('historySpacesForProfile', () => {
  it('files the default profile under the Spaces that use no profile', () => {
    expect(historySpacesForProfile(state, 'Default', {}, {})).toEqual(['me', 'side']);
    expect(historySpacesForProfile(state, 'Profile 3', { 'Profile 3': null }, {})).toEqual(['me', 'side']);
  });

  it('files a profile under every Space that uses it, mapped in this run or found by name', () => {
    expect(historySpacesForProfile(state, 'Profile 1', { 'Profile 1': 'p-client' }, {})).toEqual([
      'client',
      'clientB',
    ]);
    expect(historySpacesForProfile(state, 'Profile 1', {}, { 'Profile 1': 'Client' })).toEqual([
      'client',
      'clientB',
    ]);
    expect(historySpacesForProfile(state, 'Profile 2', {}, { 'Profile 2': 'Idle' })).toEqual([]);
  });

  it('leaves out a profile Velair does not know, instead of mixing it into the default Spaces', () => {
    expect(historySpacesForProfile(state, 'Profile 9', {}, { 'Profile 9': 'Stranger' })).toBeNull();
    expect(historySpacesForProfile(state, 'Profile 9', {}, {})).toBeNull();
  });
});
