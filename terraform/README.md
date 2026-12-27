# Terraform da primeira entrega

**Arquivo antigo.** Para ligar o sistema hoje, siga o [README da raiz](../README.md).

Esta pasta é da entrega de 05/10, quando a tela e a API rodavam em dois containers separados na própria máquina. Ela criava a rede `biblioteca-network`, o volume `biblioteca-data`, as duas imagens e os dois containers. Não cria nada em nuvem.

## Por que não usar agora

- O `backendcombanco/docker/Dockerfile` passou a juntar tela e API e espera a raiz do repositório. O `main.tf` ainda entrega a ele só a pasta `backendcombanco`, então a criação da imagem para com arquivo não encontrado.
- A tela separada procura a API dentro do próprio container, onde ela não está.

O laboratório de Terraform e Ansible que continua em uso fica no repositório [biblioteca-devops](https://github.com/tacyohenrique/biblioteca-devops).

## Se for estudar os arquivos

Dá para conferir a escrita sem criar nada, nesta pasta:

```bash
terraform init -backend=false
terraform validate
```

`terraform.tfstate`, `.terraform/` e o arquivo de trava são de cada máquina e não vão para o Git.
