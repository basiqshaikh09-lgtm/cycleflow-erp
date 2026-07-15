export default function EnvTest() {
  return (
    <div style={{ padding: "20px" }}>
      <h1>Environment Test</h1>

      <p>URL: {process.env.NEXT_PUBLIC_SUPABASE_URL || "NOT FOUND"}</p>

      <p>
        KEY:{" "}
        {process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? "FOUND" : "NOT FOUND"}
      </p>
    </div>
  );
}