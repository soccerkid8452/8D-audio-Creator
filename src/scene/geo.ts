import { GEO_B64 } from "./geoData";

export interface Geo {
  igloo: {
    position: Float32Array;
    normal: Float32Array;
    uv: Float32Array;
    centr: Float32Array;
    rand: Float32Array;
    emission: Float32Array;
    batchId: Float32Array;
    index: Uint16Array;
    pieces: number;
    centroids: Float32Array; // per piece xyz
    randoms: Float32Array; // per piece xyz
  };
  outline: Float32Array;
  ground: { position: Float32Array; normal: Float32Array; uv: Float32Array; index: Uint16Array };
  mountain: { position: Float32Array; normal: Float32Array; uv: Float32Array; index: Uint16Array };
  particles: Float32Array;
}

const CTORS: Record<string, any> = {
  Int16Array,
  Int8Array,
  Uint8Array,
  Uint16Array,
  Float32Array,
  Uint32Array,
};

function deq(src: ArrayLike<number>, scale: number, out?: Float32Array) {
  const f = out ?? new Float32Array(src.length);
  for (let i = 0; i < src.length; i++) f[i] = src[i] / scale;
  return f;
}

/** Unpacks the gzip + quantised geometry payload baked from the reference Draco meshes. */
export async function loadGeo(onProgress?: (p: number) => void): Promise<Geo> {
  onProgress?.(0.05);
  const bin = Uint8Array.from(atob(GEO_B64), (c) => c.charCodeAt(0));
  onProgress?.(0.2);

  const stream = new Blob([bin as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"));
  const buf = await new Response(stream).arrayBuffer();
  onProgress?.(0.5);

  const dv = new DataView(buf);
  const jl = dv.getUint32(0, true);
  const man: { n: string; t: string; l: number; o: number }[] = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buf, 4, jl))
  );
  const base = 4 + jl;
  const A: Record<string, any> = {};
  for (const m of man) A[m.n] = new CTORS[m.t](buf, base + m.o, m.l);

  const cen = deq(A.ig_cen, 8000);
  const rnd = deq(A.ig_rand, 255);
  const bid = Float32Array.from(A.ig_bid as Uint8Array);
  const pieces = (A.ig_bid as Uint8Array).reduce((a, b) => Math.max(a, b), 0) + 1;

  // per-piece centroid / random (first vertex of each piece)
  const centroids = new Float32Array(pieces * 3);
  const randoms = new Float32Array(pieces * 3);
  const seen = new Uint8Array(pieces);
  for (let i = 0; i < bid.length; i++) {
    const b = bid[i];
    if (seen[b]) continue;
    seen[b] = 1;
    centroids.set(cen.subarray(i * 3, i * 3 + 3), b * 3);
    randoms.set(rnd.subarray(i * 3, i * 3 + 3), b * 3);
  }

  onProgress?.(0.8);

  const geo: Geo = {
    igloo: {
      position: deq(A.ig_pos, 8000),
      normal: deq(A.ig_nrm, 127),
      uv: deq(A.ig_uv, 65535),
      centr: cen,
      rand: rnd,
      emission: deq(A.ig_emi, 255 / 1.1),
      batchId: bid,
      index: A.ig_idx,
      pieces,
      centroids,
      randoms,
    },
    outline: deq(A.ol_pos, 8000),
    ground: {
      position: deq(A.gr_pos, 2500),
      normal: deq(A.gr_nrm, 127),
      uv: deq(A.gr_uv, 65535),
      index: A.gr_idx,
    },
    mountain: {
      position: deq(A.mt_pos, 2500),
      normal: deq(A.mt_nrm, 127),
      uv: deq(A.mt_uv, 65535),
      index: A.mt_idx,
    },
    particles: deq(A.pt_pos, 2000),
  };
  onProgress?.(1);
  return geo;
}
