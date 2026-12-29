import { Manage } from "@/app/admin/[area]/workspace";

export default function Page({ searchParams }: { searchParams: Promise<{message?:string;course?:string;page?:string;graded?:string}> }) {
  return <Manage params={Promise.resolve({area:"announcements"})} searchParams={searchParams}/>;
}
