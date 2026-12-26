import { ResponseType } from "../../type/response.type";
import { SemesterType } from "../../type/semester.type";
import { crawlerHeaders } from "./headers";

export async function postSemester({
  year,
  term,
}: SemesterType): Promise<ResponseType<SemesterType & { id: string }>> {
  const res = await fetch(`${process.env.BASE_URL}/crawler/save-semester`, {
    method: "POST",
    headers: crawlerHeaders(),
    body: JSON.stringify({
      year,
      term,
    }),
  });

  if (!res.ok) {
    throw new Error(`Post Semester: ${year}-${term} HTTP ERROR!`);
  }

  return res.json();
}
