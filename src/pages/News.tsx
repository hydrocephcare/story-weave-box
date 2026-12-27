import { useSearchParams } from "react-router-dom";
import NewsFront from "@/pages/NewsFront";
import NewsList from "@/pages/NewsList";

/** /news is the front page; with a section it is the list of that section. */
export default function News() {
  const [params] = useSearchParams();
  return params.get("section") ? <NewsList /> : <NewsFront />;
}
