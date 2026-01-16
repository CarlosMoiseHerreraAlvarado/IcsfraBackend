const { prisma } = require("./prismaClient");
const bcrypt = require("bcryptjs");

async function main() {
  const email = "admin@icsfra.org";

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    console.log("Admin ya existe");
    return;
  }

  const password = await bcrypt.hash("admin123", 10);

  await prisma.user.create({
    data: {
      nombre: "Administrador",
      email,
      password,
      role: "admin",
    },
  });

  console.log("✅ Admin creado: admin@icsfra.org / admin123");
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
