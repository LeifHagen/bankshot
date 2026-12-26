{
  description = "Bankshot development environment";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
  inputs.devenv.url = "github:cachix/devenv/v2.4.0";
  inputs.devenv.inputs.nixpkgs.follows = "nixpkgs";

  outputs = { nixpkgs, devenv, ... }@inputs: {
    devShells = nixpkgs.lib.genAttrs [
      "aarch64-darwin"
      "x86_64-darwin"
      "aarch64-linux"
      "x86_64-linux"
    ] (system:
      let
        pkgs = nixpkgs.legacyPackages.${system};
        tools = {
          packages = [ pkgs.nodejs_22 pkgs.zip pkgs.unzip ];
          env.NPM_CONFIG_FUND = "false";
        };
      in {
        default = pkgs.mkShellNoCC tools;
        devenv = devenv.lib.mkShell {
          inherit inputs pkgs;
          modules = [ tools ];
        };
      });
  };
}
