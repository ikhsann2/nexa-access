import type { DetectedObject, ObjectDetection } from "@tensorflow-models/coco-ssd";

/** Nama Indonesia untuk 80 kelas COCO. */
export const LABEL: Record<string, string> = {
  person: "orang", bicycle: "sepeda", car: "mobil", motorcycle: "motor", airplane: "pesawat", bus: "bus", train: "kereta", truck: "truk", boat: "perahu", "traffic light": "lampu lalu lintas", "fire hydrant": "hidran", "stop sign": "rambu berhenti", "parking meter": "meteran parkir", bench: "bangku", bird: "burung", cat: "kucing", dog: "anjing", horse: "kuda", sheep: "domba", cow: "sapi", elephant: "gajah", bear: "beruang", zebra: "zebra", giraffe: "jerapah", backpack: "ransel", umbrella: "payung", handbag: "tas tangan", tie: "dasi", suitcase: "koper", frisbee: "frisbee", skis: "ski", snowboard: "papan salju", "sports ball": "bola", kite: "layang-layang", "baseball bat": "tongkat bisbol", "baseball glove": "sarung tangan bisbol", skateboard: "papan luncur", surfboard: "papan selancar", "tennis racket": "raket", bottle: "botol", "wine glass": "gelas kaki", cup: "cangkir", fork: "garpu", knife: "pisau", spoon: "sendok", bowl: "mangkuk", banana: "pisang", apple: "apel", sandwich: "roti isi", orange: "jeruk", broccoli: "brokoli", carrot: "wortel", "hot dog": "hot dog", pizza: "pizza", donut: "donat", cake: "kue", chair: "kursi", couch: "sofa", "potted plant": "tanaman pot", bed: "tempat tidur", "dining table": "meja", toilet: "kloset", tv: "televisi atau layar", laptop: "laptop", mouse: "mouse", remote: "remote", keyboard: "papan ketik", "cell phone": "ponsel", microwave: "microwave", oven: "oven", toaster: "pemanggang roti", sink: "wastafel", refrigerator: "kulkas", book: "buku", clock: "jam", vase: "vas", scissors: "gunting", "teddy bear": "boneka", "hair drier": "pengering rambut", toothbrush: "sikat gigi",
};
const OBSTACLE = new Set(["person", "bicycle", "car", "motorcycle", "bus", "truck", "bench", "dog", "chair", "couch", "potted plant", "bed", "dining table", "suitcase", "backpack"]);
export const SURE = 0.6, MAYBE = 0.4;

export type Found = { label: string; score: number; box: [number, number, number, number]; obstacle: boolean };

export function interpret(raw: Pick<DetectedObject, "class" | "score" | "bbox">[], width: number, height: number): Found[] {
  return raw.filter((d) => d.score >= MAYBE).sort((a, b) => b.score - a.score).slice(0, 8).map((d) => {
    const [x, y, w, h] = d.bbox, middle = (x + w / 2) / width;
    return { label: LABEL[d.class] ?? d.class, score: d.score, box: [x, y, w, h], obstacle: OBSTACLE.has(d.class) && (w * h) / (width * height) > 0.12 && (w * h) / (width * height) < 0.85 && middle > 0.2 && middle < 0.8 && (y + h) / height > 0.6 };
  });
}

const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} dan ${a.at(-1)}`);
const count = (items: Found[]) => { const m = new Map<string, number>(); items.forEach((f) => m.set(f.label, (m.get(f.label) ?? 0) + 1)); return [...m].map(([l, n]) => (n > 1 ? `${n} ${l}` : l)); };

/** Kalimat untuk dibacakan. Tidak pernah menyebut jarak, karena kamera biasa tidak mengukurnya. */
export function sentence(found: Found[], where = "Di foto ini terdapat"): string {
  if (!found.length) return "Saya tidak mengenali benda apa pun. Coba arahkan ulang kamera. Ini bukan berarti jalannya kosong.";
  const sure = count(found.filter((f) => f.score >= SURE)), maybe = count(found.filter((f) => f.score < SURE));
  const out = [];
  if (sure.length) out.push(`${where} ${list(sure)}.`);
  if (maybe.length) out.push(`${sure.length ? "Mungkin juga ada" : "Saya tidak yakin. Mungkin ada"} ${list(maybe)}.`);
  if (found.some((f) => f.obstacle)) out.push("Ada benda yang mungkin menghalangi jalan.");
  return out.join(" ");
}

let model: Promise<ObjectDetection> | null = null;
export function loadModel() {
  model ??= (async () => {
    const [tf, coco] = await Promise.all([import("@tensorflow/tfjs"), import("@tensorflow-models/coco-ssd")]);
    await tf.ready();
    return coco.load({ modelUrl: "/models/coco-ssd/model.json" });
  })().catch((e) => { model = null; throw e; });
  return model;
}
const side = (f: Found, width: number) => { const m = (f.box[0] + f.box[2] / 2) / width; return m < 0.33 ? "di kiri" : m > 0.67 ? "di kanan" : "di tengah"; };

/**
 * Memutuskan kapan sesuatu layak diucapkan saat kamera langsung menyala.
 * Benda harus terlihat di 3 dari 4 gambar terakhir, dan tidak diulang selama 15 detik sejak terakhir terlihat.
 */
export class Announcer {
  private frames: Set<string>[] = [];
  private last = new Map<string, number>();
  private spoke = -Infinity;
  next(found: Found[], width: number, at: number): string | null {
    const sure = found.filter((f) => f.score >= 0.5), key = (f: Found) => (f.obstacle ? `!${f.label}` : f.label);
    this.frames = [...this.frames.slice(-3), new Set(sure.map(key))];
    const steady = sure.filter((f) => this.frames.filter((s) => s.has(key(f))).length >= 3);
    const fresh = steady.filter((f) => at - (this.last.get(key(f)) ?? -Infinity) > 15000);
    const speak = fresh.length > 0 && at - this.spoke > 2500;
    // Yang masih terlihat dan sudah pernah disebut dianggap masih diketahui pengguna.
    for (const f of steady) if (speak || !fresh.includes(f)) this.last.set(key(f), at);
    if (!speak) return null;
    this.spoke = at;
    const block = fresh.filter((f) => f.obstacle), rest = fresh.filter((f) => !f.obstacle).slice(0, 3);
    const say = (l: Found[]) => list([...new Set(l.map((f) => `${f.label} ${side(f, width)}`))]);
    return [block.length ? `Awas, ada ${say(block)}, mungkin menghalangi jalan.` : "", rest.length ? `Ada ${say(rest)}.` : ""].filter(Boolean).join(" ");
  }
  reset() { this.frames = []; this.last.clear(); this.spoke = -Infinity; }
}

export async function detectLive(video: HTMLVideoElement): Promise<Found[]> {
  return interpret(await (await loadModel()).detect(video, 20, MAYBE), video.videoWidth, video.videoHeight);
}
export async function detect(img: HTMLCanvasElement): Promise<Found[]> {
  return interpret(await (await loadModel()).detect(img, 20, MAYBE), img.width, img.height);
}
