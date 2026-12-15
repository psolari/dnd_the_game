import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { GameError } from './game.mjs';

const MAX_MUSIC_BYTES = 64 * 1024 * 1024;
const ogg = bytes => bytes.toString('ascii', 0, 4) === 'OggS'
  && (bytes.includes('vorbis') || bytes.includes('OpusHead'));
const formats = new Map([
  ['.mp3', { mime: 'audio/mpeg', matches: bytes => bytes.toString('ascii', 0, 3) === 'ID3'
    || (bytes[0] === 0xff && (bytes[1] & 0xe6) === 0xe2) }],
  ['.ogg', { mime: 'audio/ogg', matches: ogg }],
  ['.opus', { mime: 'audio/ogg', matches: ogg }],
  ['.wav', { mime: 'audio/wav', matches: bytes => bytes.toString('ascii', 0, 4) === 'RIFF'
    && bytes.toString('ascii', 8, 12) === 'WAVE' }],
  ['.m4a', { mime: 'audio/mp4', matches: bytes => bytes.toString('ascii', 4, 8) === 'ftyp' }],
  ['.flac', { mime: 'audio/flac', matches: bytes => bytes.toString('ascii', 0, 4) === 'fLaC' }],
]);

export function validMusicBytes(extension,bytes){return Boolean(formats.get(extension)?.matches(bytes.subarray(0,128)));}

function musicPath(directory, track) {
  return join(directory, track.id + track.extension);
}

export async function receiveMusic(request, directory, filename) {
  if (!filename) throw new GameError('Choose a music file.');
  const extension = extname(filename).toLowerCase();
  const format = formats.get(extension);
  if (!format) throw new GameError('Choose an MP3, Ogg, Opus, WAV, M4A, or FLAC file.', 415);
  if (Number(request.headers['content-length']) > MAX_MUSIC_BYTES) throw new GameError('Music files can be up to 64 MiB.', 413);
  const name = basename(filename, extname(filename)).trim().slice(0, 80) || 'Untitled music';
  const track = { id: randomUUID(), name, extension };
  const file = musicPath(directory, track);
  const temporary = `${file}.part`;
  await mkdir(directory, { recursive: true, mode: 0o700 });
  try {
    const handle = await open(temporary, 'wx', 0o600);
    try {
      let header = Buffer.alloc(0);
      let size = 0;
      for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        size += chunk.length;
        if (size > MAX_MUSIC_BYTES) throw new GameError('Music files can be up to 64 MiB.', 413);
        if (header.length < 128) header = Buffer.concat([header, chunk.subarray(0, 128 - header.length)]);
        await handle.writeFile(chunk);
      }
      if (!format.matches(header)) throw new GameError('The file does not match its audio format.', 415);
    } finally {
      await handle.close();
    }
    await rename(temporary, file);
    return track;
  } finally {
    await rm(temporary, { force: true });
  }
}

export function discardMusic(directory, track) {
  return rm(musicPath(directory, track), { force: true });
}

function byteRange(value, size) {
  if (value === undefined) return { start: 0, end: size - 1 };
  const match = /^bytes=(\d*)-(\d*)$/.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end && start < size ? { start, end } : null;
}

export async function streamSound(request, response, path, size, mime, cache) {
  const partial = request.headers.range !== undefined;
  const range = byteRange(request.headers.range, size);
  const headers = { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': cache };
  if (!range) {
    response.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}` });
    response.end();
    return;
  }
  const { start, end } = range;
  if (partial) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  response.writeHead(partial ? 206 : 200, { ...headers, 'Content-Length': end - start + 1 });
  if (request.method === 'HEAD' || size === 0) {
    response.end();
    return;
  }
  await pipeline(createReadStream(path, { start, end }), response);
}

export async function streamMusic(request, response, directory, track) {
  const format = formats.get(track.extension);
  if (!format) throw new GameError('That music file is unavailable.', 404);
  const file = musicPath(directory, track);
  const info = await stat(file).catch(error => {
    if (error.code === 'ENOENT') throw new GameError('That music file is missing from the campaign save.', 404);
    throw error;
  });
  return streamSound(request, response, file, info.size, format.mime, 'private, no-store');
}
