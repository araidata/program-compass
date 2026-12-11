export async function PATCH() {
  return Response.json(
    {
      error:
        "Responsibility capacity planning is retired. Use Workforce operational work.",
    },
    { status: 410 },
  );
}
export const DELETE = PATCH;
