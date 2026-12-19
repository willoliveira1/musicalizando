package version

// Version é a versão exibida no app. Atualizar manualmente a cada entrega.
//
// É var, e não const, para a validação da atualização (Etapa 31) conseguir
// compilar um .exe que diz ser outra versão com -ldflags "-X".
var Version = "1.15.1"
