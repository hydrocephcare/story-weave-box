import HealthShell, { H2 } from "@/components/health/HealthShell";
import { ContactButtons } from "@/components/health/ContactBox";
import { POLICY } from "@/health/policy.js";
import { useSay } from "@/health/lang";

export default function HowWeWrite() {
  const say = useSay();
  return (
    <HealthShell path="/how-we-write" contact={false} title={["How we write and check", "Jinsi tunavyoandika na kukagua"]} lead={["Who writes our health pages, what is checked, and what we do not claim.", "Nani anaandika kurasa zetu za afya, nini hukaguliwa, na tusichodai."]}>
      <div className="max-w-3xl">{POLICY.map((s, i) => <section key={s.h[0]}><H2 className={i ? "" : "mt-0"}>{say(s.h)}</H2>{s.p.map((p) => <p key={p[0]} className="mt-3 text-[1.125rem] leading-relaxed">{say(p)}</p>)}</section>)}</div>
      <H2>{say(["Tell us about a mistake", "Tuambie kuhusu kosa"])}</H2>
      <div className="mt-4"><ContactButtons text={say(["Hello, I found a mistake on this OmpathStudy page: ", "Habari, nimeona kosa kwenye ukurasa huu wa OmpathStudy: "])} /></div>
      <H2>{say(["Are you a health worker?", "Je, wewe ni mhudumu wa afya?"])}</H2>
      <p className="mt-3 max-w-3xl text-[1.125rem] leading-relaxed">{say(["We are looking for doctors, clinical officers, nurses and pharmacists who will check pages under their own name.", "Tunatafuta madaktari, maafisa wa kliniki, wauguzi na wafamasia watakaokagua kurasa kwa majina yao."])}</p>
      <div className="mt-4"><ContactButtons text={say(["Hello, I am a health worker and I would like to check pages on OmpathStudy.", "Habari, mimi ni mhudumu wa afya na ningependa kukagua kurasa za OmpathStudy."])} /></div>
    </HealthShell>
  );
}
