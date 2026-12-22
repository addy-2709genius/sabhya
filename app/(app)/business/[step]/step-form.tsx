"use client";

import { useId, useState } from "react";
import { PhotoPicker } from "@/components/photo-picker";
import { altOf, Photo } from "@/components/photo";
import { Uploader } from "@/components/uploader";
import { useAutosave } from "@/components/use-autosave";
import { mainColours } from "@/lib/design-colour";
import { mediaUrl, type Media } from "@/lib/media";
import { tradeOf, type Priced, type Profile } from "@/lib/profile";
import { StepFrame, type Nav } from "./step-frame";

type Props = { nav: Nav; name: string; industry: string; industries: { slug: string; name: string }[]; profile: Profile; media: Media[] };

export function StepForm({ nav, name: savedName, industry: savedIndustry, industries, profile, media: savedMedia }: Props) {
  const { status, change, flush } = useAutosave("/api/brand");
  const [p, setP] = useState(profile);
  const [name, setName] = useState(savedName);
  const [industry, setIndustry] = useState(savedIndustry);
  const [media, setMedia] = useState(savedMedia);
  const t = tradeOf(industry);
  const put = (patch: Partial<Profile>) => {
    setP((old) => ({ ...old, ...patch }));
    change(patch);
  };
  const added = (m: Media) => setMedia((all) => [m, ...all]);
  const photos = media.filter((m) => m.kind === "image" && m.album !== "logo");

  const body = {
    details: () => (
      <>
        <Text label="Business name" value={name} max={120} onChange={(v) => { setName(v); if (v.trim()) change({ name: v }); }} />
        <div>
          <label htmlFor="industry" className="font-medium">Kind of business</label>
          <select id="industry" className="field mt-1.5" value={industry} onChange={(e) => { setIndustry(e.target.value); change({ industry: e.target.value }); }}>{industries.map((i) => <option key={i.slug} value={i.slug}>{i.name}</option>)}</select>
        </div>
        <Text label="Where are you?" value={p.location} max={160} example="Kasauli, Himachal Pradesh" onChange={(location) => put({ location })} />
        <Text label="Describe the business in a few sentences" hint="Only write what is true today. Prices go in a later step." rows={5} value={p.about} max={1500} onChange={(about) => put({ about })} />
        {t.asks.map((a) => <Text key={a.key} label={a.label} value={p.answers[a.key] ?? ""} max={300} example={a.example} onChange={(v) => put({ answers: { ...p.answers, [a.key]: v } })} />)}
      </>
    ),
    look: () => <Look p={p} put={put} media={media} added={added} />,
    photos: () => (
      <>
        <Uploader photosOnly album={industry === "restaurant" ? "food" : ["retail", "agency"].includes(industry) ? "products" : ["hospitality", "property"].includes(industry) ? "rooms" : "outside"} onUploaded={added} />
        {photos.length > 0 ? (
          <div>
            <h2 className="text-xl">{photos.length === 1 ? "1 photo" : `${photos.length} photos`} in Media Corner</h2>
            {photos.length < 4 && <p className="mt-1 text-muted">Add at least four. A reel needs four to eight.</p>}
            <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">{photos.slice(0, 15).map((m) => <li key={m.id} className="relative aspect-square overflow-hidden rounded-lg bg-sand"><Photo id={m.id} alt={altOf(m)} /></li>)}</ul>
          </div>
        ) : <p className="text-muted">Good first photos: the front of your place, what you sell, a wide view, and a close detail in daylight.</p>}
      </>
    ),
    offerings: () => <Rows rows={p.offerings} set={(offerings) => put({ offerings })} noun={t.offering} example={t.offerExample} unit={t.unit} max={30} />,
    menu: () => <Rows rows={p.menu} set={(menu) => put({ menu })} noun="Dish" example="Rajma chawal" unit="a plate" max={60} />,
    terms: () => (
      <>
        <Text label="Your terms, one on each line" hint="Payment, cancellation, refunds, timings and anything people should know first." rows={7} max={1500} value={p.terms} example={t.terms} onChange={(terms) => put({ terms })} />
        <PdfHint media={media} added={added} />
      </>
    ),
    voice: () => <Text label="How do you talk to customers?" hint="A sentence or two is enough. You can paste a message you are proud of." rows={4} max={400} value={p.voice} example={t.voice} onChange={(voice) => put({ voice })} />,
    contact: () => <Text label="How should people book or ask a question?" hint="This can appear in posts, so use details you are happy to make public." rows={3} max={300} value={p.contact} example={t.contact} onChange={(contact) => put({ contact })} />,
    review: () => null,
  }[nav.steps[nav.index].key];
  return <StepFrame nav={nav} status={status} onLeave={flush}>{body()}</StepFrame>;
}

function Text({ label, hint, value, onChange, rows, max, example }: { label: string; hint?: string; value: string; onChange: (v: string) => void; rows?: number; max: number; example?: string }) {
  const id = useId();
  const props = { id, value, maxLength: max, placeholder: example && `For example: ${example}`, className: "field mt-1.5", "aria-describedby": hint ? `${id}-hint` : undefined, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return (
    <div>
      <label htmlFor={id} className="font-medium">{label}</label>
      {hint && <p id={`${id}-hint`} className="small text-muted">{hint}</p>}
      {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
    </div>
  );
}

const blank = (unit: string): Priced => ({ name: "", price: "", unit, note: "" });

function Rows({ rows, set, noun, example, unit, max }: { rows: Priced[]; set: (r: Priced[]) => void; noun: string; example: string; unit: string; max: number }) {
  const id = useId();
  const list = rows.length ? rows : [blank(unit)];
  const edit = (n: number, patch: Partial<Priced>) => set(list.map((r, i) => (i === n ? { ...r, ...patch } : r)));
  return (
    <>
      <ul className="space-y-4">
        {list.map((r, n) => (
          <li key={n} className="card">
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
              {([["name", noun, example, 80], ["price", "Price in ₹", "3500", 40], ["unit", "Price is for", unit, 40]] as const).map(([k, label, ex, m]) => (
                <div key={k}><label htmlFor={`${id}-${k}-${n}`} className="font-medium">{label}</label><input id={`${id}-${k}-${n}`} className="field mt-1.5" maxLength={m} placeholder={ex} value={r[k]} onChange={(e) => edit(n, { [k]: e.target.value })} /></div>
              ))}
            </div>
            <div className="mt-4"><label htmlFor={`${id}-note-${n}`} className="font-medium">What is included, or any condition</label><input id={`${id}-note-${n}`} className="field mt-1.5" maxLength={200} value={r.note} onChange={(e) => edit(n, { note: e.target.value })} /></div>
            {rows.length > 0 && <button type="button" className="link small mt-3 min-h-11 text-muted" onClick={() => set(rows.filter((_, i) => i !== n))}>Remove {r.name.trim() || `number ${n + 1}`}</button>}
          </li>
        ))}
      </ul>
      {list.length < max && <button type="button" className="btn" onClick={() => set([...list, blank(unit)])}>Add another</button>}
    </>
  );
}

function PdfHint({ media, added }: { media: Media[]; added: (m: Media) => void }) {
  const pdfs = media.filter((m) => m.kind === "pdf");
  return (
    <div>
      <h2 className="text-xl">Have a PDF instead?</h2>
      <p className="mt-1 text-muted">Upload a tariff card, menu or terms. You can turn it into facts in the last step.</p>
      <div className="mt-4"><Uploader album="outside" onUploaded={added} /></div>
      {pdfs.length > 0 && <p className="small mt-3 text-muted">Saved: {pdfs.map((m) => m.name).join(", ")}</p>}
    </div>
  );
}

function Look({ p, put, media, added }: { p: Profile; put: (x: Partial<Profile>) => void; media: Media[]; added: (m: Media) => void }) {
  const [found, setFound] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const logo = media.find((m) => m.id === p.logo);
  const read = async () => {
    setFailed(false);
    try {
      const image = new Image();
      image.src = mediaUrl(p.logo!, "thumb");
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 96;
      const pen = canvas.getContext("2d", { willReadFrequently: true })!;
      pen.drawImage(image, 0, 0, 96, 96);
      const colours = mainColours(pen.getImageData(0, 0, 96, 96).data);
      setFound(colours);
      setFailed(!colours.length);
    } catch {
      setFailed(true);
    }
  };
  return (
    <>
      <div>
        <h2 className="text-xl">Logo</h2>
        {logo && (
          <div className="mt-3 flex items-center gap-5">
            <span className="relative block size-28 overflow-hidden rounded-xl border border-line bg-surface"><Photo id={logo.id} alt="Your logo" className="object-contain p-2" /></span>
            <button type="button" className="btn" onClick={() => put({ logo: null })}>Remove from designs</button>
          </div>
        )}
        <div className="mt-4"><PhotoPicker album="logo" max={1} media={media.filter((m) => m.album === "logo")} chosen={p.logo ? [p.logo] : []} onChange={([logo = null]) => put({ logo })} onAdded={(m) => { added(m); if (m.album === "logo") put({ logo: m.id }); }} /></div>
      </div>
      <div>
        <h2 className="text-xl">Colours</h2>
        <div className="mt-3 flex flex-wrap gap-6">
          {([["main", "Main colour"], ["second", "Second colour"]] as const).map(([k, label]) => (
            <label key={k} className="flex items-center gap-3 font-medium"><input type="color" value={p.colours[k]} onChange={(e) => put({ colours: { ...p.colours, [k]: e.target.value } })} className="size-12 cursor-pointer rounded-lg border border-edge bg-surface p-1" />{label}</label>
          ))}
        </div>
        {p.logo && <button type="button" className="btn mt-4" onClick={read}>Suggest colours from the logo</button>}
        {failed && <p className="small mt-2 text-muted">The logo is black, white or see-through, so it has no colours to suggest.</p>}
        {found.length > 0 && (
          <div className="mt-4">
            <p className="small text-muted">Choose one for your main colour.</p>
            <div className="mt-2 flex gap-2">{found.map((c) => <button key={c} type="button" aria-label={`Use ${c}`} onClick={() => put({ colours: { ...p.colours, main: c } })} className="size-11 rounded-full border border-line" style={{ background: c }} />)}</div>
          </div>
        )}
        <div className="mt-6 max-w-sm rounded-xl p-6" style={{ background: p.colours.second, color: p.colours.main }}><p className="font-heading text-2xl">How they look together</p><p className="mt-1">If this is hard to read, Sabhya changes the text colour in your designs.</p></div>
      </div>
    </>
  );
}
