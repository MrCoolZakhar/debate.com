/** The text pasted with a paper. A lone web address (the Google Docs link) is a real link. */
export default function PaperText({ text }: { text: string }) {
  const value = text.trim();
  if (!/^https?:\/\/\S+$/i.test(value)) return <>{text}</>;
  return (
    <a href={value} target="_blank" rel="noopener noreferrer"
      className="underline [overflow-wrap:anywhere] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]/40 rounded-sm">
      {value}
    </a>
  );
}
